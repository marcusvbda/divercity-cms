import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/authz'
import { prisma } from '@/lib/prisma'
import { UpdateContractPaymentSchema, getPartialPaymentErrors } from '@/lib/schemas/parties'
import { isCardInstallments, isPaymentMethod, isPaymentPlan } from '@/lib/payment-choice'

const LOCKED_STATUSES = ['signed', 'completed', 'cancelled']

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { response } = await requireRole(['admin'])
  if (response) return response

  const { id } = await params
  const contractId = Number(id)
  if (!Number.isInteger(contractId)) {
    return NextResponse.json({ error: 'Contrato não encontrado' }, { status: 404 })
  }

  const body = await req.json().catch(() => null)
  const parsed = UpdateContractPaymentSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const existing = await prisma.contract.findUnique({ where: { id: contractId } })
  if (!existing) return NextResponse.json({ error: 'Contrato não encontrado' }, { status: 404 })

  const nextInfo = parsed.data.additionalInfo || null
  const nextValue = parsed.data.value
  const locked = LOCKED_STATUSES.includes(existing.status)

  if (!locked) {
    const partialErrors = getPartialPaymentErrors(parsed.data)
    const firstError = Object.values(partialErrors)[0]
    if (firstError) return NextResponse.json({ error: firstError }, { status: 400 })

    const { paymentPlan, paymentMethod, cardInstallments } = parsed.data
    if (paymentPlan && !isPaymentPlan(paymentPlan)) {
      return NextResponse.json({ error: 'Opção de pagamento inválida' }, { status: 400 })
    }
    if (paymentMethod && !isPaymentMethod(paymentMethod)) {
      return NextResponse.json({ error: 'Forma de pagamento inválida' }, { status: 400 })
    }
    if (paymentMethod === 'card' && !isCardInstallments(cardInstallments)) {
      return NextResponse.json({ error: 'Escolha o parcelamento no cartão (1x, 2x ou 3x)' }, { status: 400 })
    }
  }

  if (locked) {
    const sameValue =
      nextValue === null ? existing.value === null : existing.value !== null && existing.value.toNumber() === nextValue
    const sameInfo = nextInfo === (existing.additionalInfo || null)
    if (!sameValue || !sameInfo) {
      return NextResponse.json(
        { error: 'Valor e informações adicionais não podem ser alterados após a assinatura' },
        { status: 403 },
      )
    }
  }

  const contract = await prisma.contract.update({
    where: { id: contractId },
    data: {
      value: nextValue,
      additionalInfo: nextInfo,
      paymentStatus: parsed.data.paymentStatus,
      ...(!locked && parsed.data.paymentPlan !== undefined
        ? {
            paymentPlan: parsed.data.paymentPlan || null,
            paymentMethod: parsed.data.paymentMethod || null,
            cardInstallments: parsed.data.paymentMethod === 'card' ? parsed.data.cardInstallments ?? null : null,
          }
        : {}),
      ...(!locked && parsed.data.paymentStatus === 'partial'
        ? {
            entryAmount: parsed.data.entryAmount,
            entryDate: new Date(`${parsed.data.entryDate}T00:00:00.000Z`),
            settlementAmount: parsed.data.settlementAmount,
            settlementDate: new Date(`${parsed.data.settlementDate}T00:00:00.000Z`),
          }
        : {}),
    },
  })
  return NextResponse.json(contract)
}
