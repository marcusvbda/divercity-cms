import { z } from 'zod'
import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/authz'
import { prisma } from '@/lib/prisma'

const LOCKED_STATUSES = ['signed', 'completed', 'cancelled']

const BodySchema = z.object({ templateId: z.number().int().positive() })

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { response } = await requireRole(['admin'])
  if (response) return response

  const { id } = await params
  const contractId = Number(id)
  if (!Number.isInteger(contractId)) {
    return NextResponse.json({ error: 'Contrato não encontrado' }, { status: 404 })
  }

  const parsed = BodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Modelo inválido' }, { status: 400 })

  const [contract, template] = await Promise.all([
    prisma.contract.findUnique({ where: { id: contractId } }),
    prisma.contractTemplate.findUnique({ where: { id: parsed.data.templateId } }),
  ])
  if (!contract) return NextResponse.json({ error: 'Contrato não encontrado' }, { status: 404 })
  if (!template) return NextResponse.json({ error: 'Modelo não encontrado' }, { status: 404 })
  if (LOCKED_STATUSES.includes(contract.status)) {
    return NextResponse.json({ error: 'Contrato assinado ou cancelado não pode trocar de modelo' }, { status: 403 })
  }

  const existingValues = (contract.fieldValues ?? {}) as Record<string, string>

  const updated = await prisma.$transaction(async (tx) => {
    await tx.party.update({
      where: { id: contract.partyId },
      data: { contractTemplateId: template.id },
    })
    return tx.contract.update({
      where: { id: contractId },
      data: {
        body: template.body,
        fieldValues: Object.fromEntries(template.variables.map((v) => [v, existingValues[v] ?? ''])),
      },
    })
  })

  return NextResponse.json(updated)
}
