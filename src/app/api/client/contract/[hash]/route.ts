import { z } from 'zod'
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { isSlotAvailable } from '@/lib/party-budget'
import { getHolidayDates } from '@/lib/party-holidays'
import { getPartyScheduleError, wallClockFromUtcDigits } from '@/lib/party-schedule'
import { validatePaymentChoice } from '@/lib/payment-choice'
import {
  getCustomerField,
  isAdultsCountVariable,
  isChildrenCountVariable,
  MAX_PARTICIPANTS,
  MIN_CHILDREN,
  REQUIRED_INTAKE_FIELDS,
  isFullName,
  isClientEditablePartyVariable,
  utcDateInput,
  utcTimeInput,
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

  const rawPayment = body?.payment as { plan?: unknown; method?: unknown; installments?: unknown } | undefined
  const choice = {
    plan: typeof rawPayment?.plan === 'string' ? rawPayment.plan : null,
    method: typeof rawPayment?.method === 'string' ? rawPayment.method : null,
    installments: typeof rawPayment?.installments === 'number' ? rawPayment.installments : null,
  }
  const paymentError = validatePaymentChoice(choice)
  if (paymentError) return NextResponse.json({ error: paymentError }, { status: 400 })
  const paymentChoice = {
    paymentPlan: choice.plan!,
    paymentMethod: choice.method!,
    cardInstallments: choice.method === 'card' ? choice.installments : null,
  }

  const submitted = parsed.data
  const hasValue = (key: string) => (submitted[key] ?? '').trim() !== ''
  const missingRequired = REQUIRED_INTAKE_FIELDS.some((key) => !hasValue(key))
  if (missingRequired) {
    return NextResponse.json({ error: 'Preencha todos os campos obrigatórios' }, { status: 400 })
  }
  if (!isFullName(submitted.cliente_name)) {
    return NextResponse.json({ error: 'Informe o nome completo' }, { status: 400 })
  }
  const childrenKey = Object.keys(submitted).find(isChildrenCountVariable)
  if (!childrenKey || !hasValue(childrenKey)) {
    return NextResponse.json({ error: `A quantidade de crianças deve ser no mínimo ${MIN_CHILDREN}` }, { status: 400 })
  }

  const { party } = existing
  const customerData: Partial<Record<CustomerFieldName, string>> = {}
  const partySchedule: { festa_date?: string; festa_starttime?: string; festa_endtime?: string } = {}
  let childrenCount: number | undefined
  let adultsCount: number | undefined

  for (const [key, rawValue] of Object.entries(parsed.data)) {
    const value = rawValue.trim()

    if (isAdultsCountVariable(key)) {
      if (value === '') continue
      if (!/^\d{1,3}$/.test(value)) {
        return NextResponse.json({ error: 'Informe a quantidade de adultos (0 ou mais)' }, { status: 400 })
      }
      adultsCount = Number(value)
      continue
    }

    if (isChildrenCountVariable(key)) {
      if (!/^\d{1,3}$/.test(value) || Number(value) < MIN_CHILDREN) {
        return NextResponse.json({ error: `A quantidade de crianças deve ser no mínimo ${MIN_CHILDREN}` }, { status: 400 })
      }
      childrenCount = Number(value)
      continue
    }

    if (isClientEditablePartyVariable(key)) {
      if (value !== '') partySchedule[key as keyof typeof partySchedule] = value
      continue
    }

    const customerField = getCustomerField(key)
    if (!customerField || value === '') continue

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
  }

  const partyData: {
    date?: Date
    dateEnd?: Date | null
    childrenCount?: number
    adultsCount?: number
    totalParticipants?: number
  } = {}

  if (Object.keys(partySchedule).length > 0) {
    const dateStr = partySchedule.festa_date ?? utcDateInput(party.date)
    const startTime = partySchedule.festa_starttime ?? utcTimeInput(party.date)
    const endTime = partySchedule.festa_endtime ?? utcTimeInput(party.dateEnd)

    if (partySchedule.festa_date && !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return NextResponse.json({ error: 'Data inválida' }, { status: 400 })
    }
    if (
      (partySchedule.festa_starttime && !/^\d{2}:\d{2}$/.test(startTime)) ||
      (partySchedule.festa_endtime && !/^\d{2}:\d{2}$/.test(endTime))
    ) {
      return NextResponse.json({ error: 'Horário inválido' }, { status: 400 })
    }

    const newStart = new Date(`${dateStr}T${startTime}:00.000Z`)
    const newEnd = endTime ? new Date(`${dateStr}T${endTime}:00.000Z`) : null
    if (Number.isNaN(newStart.getTime()) || (newEnd && Number.isNaN(newEnd.getTime()))) {
      return NextResponse.json({ error: 'Data ou horário inválido' }, { status: 400 })
    }

    const changed =
      newStart.getTime() !== party.date.getTime() ||
      (newEnd?.getTime() ?? null) !== (party.dateEnd?.getTime() ?? null)

    if (changed) {
      if (newEnd && newEnd <= newStart) {
        return NextResponse.json({ error: 'O horário de término deve ser depois do início' }, { status: 400 })
      }
      if (newStart.getTime() <= Date.now()) {
        return NextResponse.json({ error: 'A data da festa deve ser no futuro' }, { status: 400 })
      }
      const scheduleError = getPartyScheduleError(wallClockFromUtcDigits(newStart, newEnd), await getHolidayDates())
      if (scheduleError) return NextResponse.json({ error: scheduleError }, { status: 400 })
      const effectiveEnd = newEnd ?? new Date(newStart.getTime() + 4 * 60 * 60 * 1000)
      if (!(await isSlotAvailable(newStart, effectiveEnd, party.id))) {
        return NextResponse.json(
          { error: 'Esta data não está disponível. Escolha outra ou fale com o Divercity Park.' },
          { status: 409 },
        )
      }
      partyData.date = newStart
      partyData.dateEnd = newEnd
    }
  }

  if (childrenCount !== undefined || adultsCount !== undefined) {
    const nextChildren = childrenCount ?? party.childrenCount ?? 0
    const nextAdults = adultsCount ?? party.adultsCount ?? 0
    if (nextChildren + nextAdults > MAX_PARTICIPANTS) {
      return NextResponse.json(
        { error: `A soma de adultos e crianças não pode ultrapassar ${MAX_PARTICIPANTS}` },
        { status: 400 },
      )
    }
    if (childrenCount !== undefined && childrenCount !== party.childrenCount) partyData.childrenCount = childrenCount
    if (adultsCount !== undefined && adultsCount !== party.adultsCount) partyData.adultsCount = adultsCount
    if (Object.hasOwn(partyData, 'childrenCount') || Object.hasOwn(partyData, 'adultsCount')) {
      const previousTotal = (party.childrenCount ?? 0) + (party.adultsCount ?? 0)
      if (party.totalParticipants == null || party.totalParticipants === previousTotal) {
        partyData.totalParticipants = nextChildren + nextAdults
      }
    }
  }

  try {
    const contract = await prisma.$transaction(async (tx) => {
      if (Object.keys(customerData).length > 0) {
        await tx.customer.update({ where: { id: party.customerId }, data: customerData })
      }
      if (Object.keys(partyData).length > 0) {
        await tx.party.update({ where: { id: party.id }, data: partyData })
      }
      return tx.contract.update({
        where: { clientToken: hash },
        data: { ...paymentChoice, clientSubmittedAt: new Date(), clientLinkOpen: false },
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
