export const PAYMENT_PLANS = [
  {
    value: 'partial',
    number: 1,
    title: 'Pagamento parcial',
    description: 'Pagamento somente do salão no ato da reserva.',
  },
  {
    value: 'total',
    number: 2,
    title: 'Pagamento total',
    description: 'Pagamento do salão + 10 passaportes no ato da reserva.',
  },
  {
    value: 'advance_passports',
    number: 3,
    title: 'Pagamento antecipado de todos os passaportes',
    description: 'Pagamento do salão + quantidade total de passaportes desejada no ato da reserva.',
  },
] as const

export type PaymentPlan = (typeof PAYMENT_PLANS)[number]['value']
export type PaymentMethod = 'pix' | 'card'

export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'pix', label: 'PIX' },
  { value: 'card', label: 'Cartão' },
]

export function getPaymentPlanNotes(plan: string, childrenCount: number): string[] {
  if (plan === 'partial') {
    return [
      'O valor dos passaportes deverá ser acertado no dia do evento, em 1x no cartão ou PIX, sendo no mínimo 10 unidades.',
      'Se houver excedentes, serão contabilizados junto.',
    ]
  }
  if (plan === 'total') {
    return ['O mínimo de 10 passaportes + qualquer excedente será cobrado no dia do evento, em 1x no cartão ou PIX.']
  }
  if (plan === 'advance_passports') {
    return [
      childrenCount > 0
        ? `Pagamento antecipado de todos os passaportes: ${childrenCount} ${childrenCount === 1 ? 'passaporte' : 'passaportes'}, igual à quantidade de crianças informada.`
        : 'Pagamento antecipado de todos os passaportes: igual à quantidade de crianças informada.',
      'Se não usar todos os passaportes, o valor não é reembolsado.',
    ]
  }
  return []
}

export const CARD_INSTALLMENTS = [1, 2, 3] as const

export type PaymentChoice = {
  paymentPlan?: string | null
  paymentMethod?: string | null
  cardInstallments?: number | null
}

export const PAYMENT_CHOICE_VARIABLES: string[] = [
  'contrato_forma_pagamento',
  'contrato_opcao_pagamento',
  'contrato_metodo_pagamento',
  'contrato_parcelas',
]

const PAYMENT_CHOICE_LABELS: Record<string, string> = {
  contrato_forma_pagamento: 'Forma de pagamento escolhida',
  contrato_opcao_pagamento: 'Opção de pagamento',
  contrato_metodo_pagamento: 'Pagamento (PIX ou cartão)',
  contrato_parcelas: 'Parcelas no cartão',
}

const PAYMENT_CHOICE_VARIABLE_SET = new Set(PAYMENT_CHOICE_VARIABLES)

export function isPaymentChoiceVariable(key: string): boolean {
  return PAYMENT_CHOICE_VARIABLE_SET.has(key)
}

export function isPaymentPlan(value: unknown): value is PaymentPlan {
  return PAYMENT_PLANS.some((p) => p.value === value)
}

export function isPaymentMethod(value: unknown): value is PaymentMethod {
  return value === 'pix' || value === 'card'
}

export function isCardInstallments(value: unknown): value is (typeof CARD_INSTALLMENTS)[number] {
  return (CARD_INSTALLMENTS as readonly unknown[]).includes(value)
}

export function validatePaymentChoice(choice: {
  plan: string | null
  method: string | null
  installments: number | null
}): string | null {
  if (!isPaymentPlan(choice.plan)) return 'Escolha uma das opções de pagamento'
  if (!isPaymentMethod(choice.method)) return 'Escolha PIX ou cartão'
  if (choice.method === 'card' && !isCardInstallments(choice.installments)) {
    return 'Escolha o parcelamento no cartão (1x, 2x ou 3x)'
  }
  return null
}

export function buildPaymentChoiceValues(choice: PaymentChoice): Record<string, string> {
  const plan = PAYMENT_PLANS.find((p) => p.value === choice.paymentPlan)
  const method = isPaymentMethod(choice.paymentMethod) ? choice.paymentMethod : null
  const installments = isCardInstallments(choice.cardInstallments) ? choice.cardInstallments : null

  const planText = plan ? `Opção ${plan.number} | ${plan.title}` : ''
  const methodText = method === 'pix' ? 'PIX' : method === 'card' ? 'Cartão' : ''
  const installmentsText = method === 'card' && installments ? `${installments}x` : ''
  const methodWithInstallments = method === 'card' ? `Cartão em ${installments ?? '?'}x` : methodText

  return {
    contrato_opcao_pagamento: planText,
    contrato_metodo_pagamento: methodText,
    contrato_parcelas: installmentsText,
    contrato_forma_pagamento: plan && method ? `${planText} — ${methodWithInstallments}` : '',
  }
}

export function getPaymentChoiceLabel(key: string): string | null {
  return PAYMENT_CHOICE_LABELS[key] ?? null
}
