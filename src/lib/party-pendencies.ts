export type PartyPendencyKey = 'payment' | 'contract' | 'guests' | 'decoration'

export type PartyPendency = {
  key: PartyPendencyKey
  label: string
  detail?: string
}

export type PartyPendencyInput = {
  status: string
  decorationBy?: string | null
  decorationSetupTime?: string | null
  decorationRemovalTime?: string | null
  contract?: { status: string; paymentStatus: string } | null
  _count?: { guests: number } | null
}

const PAYMENT_DETAIL: Record<string, string> = {
  unpaid: 'Não pago',
  partial: 'Pagamento parcial',
}

const isBlank = (value?: string | null) => !value || value.trim() === ''

export function getPartyPendencies(party: PartyPendencyInput): PartyPendency[] {
  if (party.status === 'cancelled') return []

  const pendencies: PartyPendency[] = []

  if (party.contract?.paymentStatus !== 'paid') {
    pendencies.push({
      key: 'payment',
      label: 'Pagamento pendente',
      detail: party.contract
        ? PAYMENT_DETAIL[party.contract.paymentStatus]
        : 'Sem contrato',
    })
  }

  if (
    party.contract?.status !== 'signed' &&
    party.contract?.status !== 'completed'
  ) {
    pendencies.push({ key: 'contract', label: 'Contrato não assinado' })
  }

  const isUpcoming = party.status !== 'completed'

  if (isUpcoming && party._count && party._count.guests === 0) {
    pendencies.push({ key: 'guests', label: 'Sem lista de convidados' })
  }

  const missingDecoration = [
    isBlank(party.decorationBy) && 'quem faz a decoração',
    isBlank(party.decorationSetupTime) && 'horário da decoração',
    isBlank(party.decorationRemovalTime) && 'horário de retirada do material',
  ].filter(Boolean) as string[]
  if (isUpcoming && missingDecoration.length > 0) {
    pendencies.push({
      key: 'decoration',
      label: 'Sem informação de decoração',
      detail: `Falta: ${missingDecoration.join(', ')}`,
    })
  }

  return pendencies
}
