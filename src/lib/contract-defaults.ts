const BLOCKED_KEYS = new Set([
  // ids
  'id',
  // customer FKs
  'customerId', 'customer_id',
  // party FKs
  'contractTemplateId', 'contract_template_id',
  'partyId', 'party_id',
  // timestamps
  'createdAt', 'created_at',
  'updatedAt', 'updated_at',
  // relations
  'parties', 'customer', 'contractTemplate', 'contract',
])

const DATE_KEYS = new Set(['date', 'dateEnd', 'date_end'])

export function camelToSnake(str: string): string {
  return str.replace(/[A-Z]/g, c => `_${c.toLowerCase()}`)
}

function formatValue(key: string, value: unknown): string {
  if (value == null) return ''
  if (DATE_KEYS.has(key) && (value instanceof Date || typeof value === 'string')) {
    try {
      return new Date(value as string).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
    } catch { /* fall through */ }
  }
  return String(value)
}

type PartyLike = { customer: Record<string, unknown> } & Record<string, unknown>

export const CUSTOMER_FIELD_BY_VARIABLE = {
  cliente_name: 'name',
  cliente_cpf: 'cpf',
  cliente_email: 'email',
  cliente_phone: 'phone',
  cliente_rg: 'rg',
  cliente_address: 'address',
  cliente_endereco: 'address',
  cliente_address_number: 'addressNumber',
  cliente_numero: 'addressNumber',
  cliente_complement: 'complement',
  cliente_complemento: 'complement',
  cliente_neighborhood: 'neighborhood',
  cliente_bairro: 'neighborhood',
  cliente_zip_code: 'zipCode',
  cliente_cep: 'zipCode',
  cliente_city: 'city',
  cliente_cidade: 'city',
  cliente_state: 'state',
  cliente_estado: 'state',
} as const

export type CustomerFieldName = (typeof CUSTOMER_FIELD_BY_VARIABLE)[keyof typeof CUSTOMER_FIELD_BY_VARIABLE]

export function getCustomerField(variable: string): CustomerFieldName | null {
  return Object.hasOwn(CUSTOMER_FIELD_BY_VARIABLE, variable)
    ? CUSTOMER_FIELD_BY_VARIABLE[variable as keyof typeof CUSTOMER_FIELD_BY_VARIABLE]
    : null
}

const PARTY_FIELD_NAMES = [
  'date', 'dateEnd', 'status', 'childrenCount', 'adultsCount', 'totalParticipants',
  'paymentOption', 'salonPrice', 'passportPackagePrice', 'passportSinglePrice',
  'passportSingleCount', 'totalPrice', 'termsAcceptedAt',
]
const PARTY_VARIABLES = new Set(
  PARTY_FIELD_NAMES.flatMap((name) => [`festa_${name}`, `festa_${camelToSnake(name)}`]),
)

export function isFreeVariable(key: string): boolean {
  if (key.startsWith('cliente_')) return getCustomerField(key) === null
  if (key.startsWith('festa_')) return !PARTY_VARIABLES.has(key)
  return false
}

export function buildDefaultValues(party: PartyLike): Record<string, string> {
  const result: Record<string, string> = {}

  for (const [key, value] of Object.entries(party.customer)) {
    if (BLOCKED_KEYS.has(key)) continue
    if (value == null || value === '' || typeof value === 'object') continue
    result[`cliente_${camelToSnake(key)}`] = formatValue(key, value)
  }

  for (const [variable, field] of Object.entries(CUSTOMER_FIELD_BY_VARIABLE)) {
    const value = party.customer[field]
    if (value == null || value === '' || typeof value === 'object') continue
    result[variable] = String(value)
  }

  for (const [key, value] of Object.entries(party)) {
    if (BLOCKED_KEYS.has(key)) continue
    if (value == null || value === '' || typeof value === 'object') continue
    const formatted = formatValue(key, value)
    result[`festa_${camelToSnake(key)}`] = formatted
    result[`festa_${key}`] = formatted
  }

  return result
}

export function isDefaultVariable(key: string): boolean {
  return key.startsWith('cliente_') || key.startsWith('festa_') || key.startsWith('contrato_') || key === 'today_date'
}

export const CONTRACT_PAYMENT_STATUS_LABELS: Record<'unpaid' | 'partial' | 'paid', string> = {
  unpaid: 'Não pago',
  partial: 'Parcial',
  paid: 'Pago',
}

type ContractLike = {
  value?: { toString(): string } | string | number | null
  paymentStatus?: 'unpaid' | 'partial' | 'paid' | null
  additionalInfo?: string | null
}

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

function formatToday(): string {
  return new Date().toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Sao_Paulo',
  })
}

export function buildContractValues(contract: ContractLike): Record<string, string> {
  const amount = contract.value == null ? NaN : Number(String(contract.value))
  const today = formatToday()
  return {
    contrato_data: today,
    today_date: today,
    contrato_valor: Number.isFinite(amount) ? BRL.format(amount) : '',
    contrato_status_pagamento: contract.paymentStatus
      ? CONTRACT_PAYMENT_STATUS_LABELS[contract.paymentStatus]
      : '',
    contrato_informacoes_adicionais: contract.additionalInfo ?? '',
  }
}

const DEFAULT_VARIABLE_LABELS: Record<string, string> = {
  cliente_name: 'Nome',
  cliente_cpf: 'CPF',
  cliente_email: 'E-mail',
  cliente_phone: 'Telefone',
  cliente_rg: 'RG',
  cliente_address: 'Endereço',
  cliente_address_number: 'Número',
  cliente_complement: 'Complemento',
  cliente_neighborhood: 'Bairro',
  cliente_zip_code: 'CEP',
  cliente_city: 'Cidade',
  cliente_state: 'Estado',
  cliente_endereco: 'Endereço',
  cliente_numero: 'Número',
  cliente_complemento: 'Complemento',
  cliente_bairro: 'Bairro',
  cliente_cep: 'CEP',
  cliente_cidade: 'Cidade',
  cliente_estado: 'Estado',
  festa_starttime: 'Horário de início',
  festa_endtime: 'Horário de término',
  festa_pagtoreserva: 'Pagamento da reserva',
  festa_date: 'Data de início',
  festa_date_end: 'Data de término',
  festa_dateEnd: 'Data de término',
  festa_status: 'Status',
  festa_children_count: 'Quantidade de crianças',
  festa_childrenCount: 'Quantidade de crianças',
  festa_adults_count: 'Quantidade de adultos',
  festa_adultsCount: 'Quantidade de adultos',
  festa_total_participants: 'Total de participantes',
  festa_totalParticipants: 'Total de participantes',
  festa_payment_option: 'Opção de pagamento',
  festa_paymentOption: 'Opção de pagamento',
  festa_salon_price: 'Valor do salão',
  festa_salonPrice: 'Valor do salão',
  festa_passport_package_price: 'Valor do pacote de passaportes',
  festa_passportPackagePrice: 'Valor do pacote de passaportes',
  festa_passport_single_price: 'Valor do passaporte avulso',
  festa_passportSinglePrice: 'Valor do passaporte avulso',
  festa_passport_single_count: 'Passaportes avulsos',
  festa_passportSingleCount: 'Passaportes avulsos',
  festa_total_price: 'Valor total',
  festa_totalPrice: 'Valor total',
  festa_terms_accepted_at: 'Termos aceitos em',
  festa_termsAcceptedAt: 'Termos aceitos em',
  contrato_data: 'Data do contrato',
  today_date: 'Data do contrato',
  contrato_valor: 'Valor do contrato',
  contrato_status_pagamento: 'Status de pagamento',
  contrato_informacoes_adicionais: 'Informações adicionais',
}

export function getDefaultVariableLabel(key: string): string {
  const known = DEFAULT_VARIABLE_LABELS[key]
  if (known) return known
  const bare = key.replace(/^(cliente|festa|contrato)_/, '').replace(/_/g, ' ').trim()
  if (!bare) return key
  return bare.charAt(0).toUpperCase() + bare.slice(1)
}
