import { z } from 'zod'
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import {
  getCustomerField,
  isDefaultVariable,
  isFreeVariable,
  type CustomerFieldName,
} from '@/lib/contract-defaults'
import { ContractFieldValuesSchema } from '@/lib/schemas/parties'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params
  const contract = await prisma.contract.findUnique({
    where: { clientToken: hash },
    include: { party: { include: { customer: true, contractTemplate: true } } },
  })
  if (!contract) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(contract)
}

const CONTRACT_INCLUDE = { party: { include: { customer: true, contractTemplate: true } } } as const

const EmailSchema = z.string().email()

function bodyHasVariable(body: string, key: string) {
  return new RegExp(`\\{\\{\\s*${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\}\\}`).test(body)
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params
  const body = await req.json().catch(() => null)

  const parsed = ContractFieldValuesSchema.safeParse(body?.fieldValues)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
  }

  const existing = await prisma.contract.findUnique({
    where: { clientToken: hash },
    include: { party: { include: { customer: true, contractTemplate: true } } },
  })
  if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (!existing.clientLinkOpen) return NextResponse.json({ error: 'Link indisponível' }, { status: 403 })
  if (existing.status === 'signed' || existing.status === 'completed') {
    return NextResponse.json({ error: 'Contrato já assinado' }, { status: 403 })
  }
  if (existing.status === 'cancelled' || existing.party.status === 'cancelled') {
    return NextResponse.json({ error: 'Esta reserva foi cancelada' }, { status: 403 })
  }

  const { party } = existing
  const extraVariables = new Set(party.contractTemplate.variables.filter((v) => !isDefaultVariable(v)))
  const existingValues = (existing.fieldValues ?? {}) as Record<string, string>
  const merged: Record<string, string> = { ...existingValues }
  const accepted: string[] = []
  const customerData: Partial<Record<CustomerFieldName, string>> = {}

  for (const [key, rawValue] of Object.entries(parsed.data)) {
    const value = rawValue.trim()
    const customerField = getCustomerField(key)

    if (customerField) {
      if (value === '' || !bodyHasVariable(existing.body, key)) continue

      if (customerField === 'email') {
        if (!EmailSchema.safeParse(value).success) {
          return NextResponse.json({ error: 'E-mail inválido' }, { status: 400 })
        }
        customerData.email = value
      } else if (customerField === 'phone') {
        const digits = value.replace(/\D/g, '')
        if (digits.length < 10 || digits.length > 13) {
          return NextResponse.json({ error: 'Telefone inválido' }, { status: 400 })
        }
        customerData.phone = digits
      } else if (customerField === 'cpf') {
        const digits = value.replace(/\D/g, '')
        if (digits.length !== 11) return NextResponse.json({ error: 'CPF inválido' }, { status: 400 })
        customerData.cpf = digits
      } else if (customerField === 'zipCode') {
        const digits = value.replace(/\D/g, '')
        if (digits.length !== 8) return NextResponse.json({ error: 'CEP inválido' }, { status: 400 })
        customerData.zipCode = digits
      } else if (customerField === 'state') {
        const uf = value.toUpperCase()
        if (!/^[A-Z]{2}$/.test(uf)) {
          return NextResponse.json({ error: 'Estado inválido. Use a sigla com 2 letras' }, { status: 400 })
        }
        customerData.state = uf
      } else {
        customerData[customerField] = value
      }
      continue
    }

    const isFreeCustomerVariable = key.startsWith('cliente_') && isFreeVariable(key)
    if (extraVariables.has(key) || (isFreeCustomerVariable && bodyHasVariable(existing.body, key))) {
      merged[key] = rawValue
      if (value !== '') accepted.push(key)
    }
  }

  try {
    const contract = await prisma.$transaction(async (tx) => {
      if (Object.keys(customerData).length > 0) {
        await tx.customer.update({ where: { id: party.customerId }, data: customerData })
      }
      return tx.contract.update({
        where: { clientToken: hash },
        data: {
          fieldValues: merged,
          clientFilledKeys: [...new Set([...existing.clientFilledKeys, ...accepted])],
        },
        include: CONTRACT_INCLUDE,
      })
    })
    return NextResponse.json(contract)
  } catch (err) {
    if (typeof err === 'object' && err !== null && 'code' in err && err.code === 'P2002') {
      return NextResponse.json({ error: 'Já existe um cliente cadastrado com este CPF' }, { status: 409 })
    }
    console.error(err)
    return NextResponse.json({ error: 'Erro ao salvar seus dados' }, { status: 500 })
  }
}
