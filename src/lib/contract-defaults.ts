import { currencyToWordsPtBR } from '@/lib/currency-words'
import { buildPaymentChoiceValues, getPaymentChoiceLabel } from '@/lib/payment-choice'

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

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

const MONEY_KEYS = new Set([
  'salonPrice', 'passportPackagePrice', 'passportSinglePrice', 'totalPrice',
])

function formatValue(key: string, value: unknown): string {
  if (value == null) return ''
  if (MONEY_KEYS.has(key)) {
    const amount = Number(String(value))
    if (Number.isFinite(amount)) return BRL.format(amount)
  }
  if (DATE_KEYS.has(key) && (value instanceof Date || typeof value === 'string')) {
    try {
      return new Date(value as string).toLocaleDateString('pt-BR', { timeZone: 'UTC' })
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

export const CLIENT_EDITABLE_PARTY_VARIABLES = [
  'festa_date',
  'festa_starttime',
  'festa_endtime',
  'festa_children_count',
  'festa_childrenCount',
  'festa_adults_count',
  'festa_adultsCount',
] as const

export function isAdultsCountVariable(variable: string): boolean {
  return variable === 'festa_adults_count' || variable === 'festa_adultsCount'
}

export const MAX_PARTICIPANTS = 50
export const MIN_CHILDREN = 10

export const REQUIRED_INTAKE_FIELDS = [
  'cliente_name',
  'cliente_rg',
  'cliente_cpf',
  'cliente_endereco',
  'cliente_numero',
  'cliente_bairro',
  'cliente_cep',
  'cliente_cidade',
  'cliente_estado',
  'cliente_phone',
  'cliente_email',
] as const

export function isRequiredIntakeField(variable: string): boolean {
  return (REQUIRED_INTAKE_FIELDS as readonly string[]).includes(variable)
}

export function isFullName(value: string): boolean {
  return value.trim().split(/\s+/).filter((part) => part.length > 0).length >= 2
}

export const INTAKE_FIELDS = [
  'cliente_name',
  'cliente_rg',
  'cliente_cpf',
  'cliente_endereco',
  'cliente_numero',
  'cliente_complemento',
  'cliente_bairro',
  'cliente_cep',
  'cliente_cidade',
  'cliente_estado',
  'cliente_phone',
  'cliente_email',
  'festa_date',
  'festa_starttime',
  'festa_endtime',
  'festa_children_count',
  'festa_adults_count',
]

export function isChildrenCountVariable(variable: string): boolean {
  return variable === 'festa_children_count' || variable === 'festa_childrenCount'
}

export function isClientEditablePartyVariable(variable: string): boolean {
  return (CLIENT_EDITABLE_PARTY_VARIABLES as readonly string[]).includes(variable)
}

export function utcDateInput(value: unknown): string {
  const d = new Date(value as string)
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10)
}

export function utcTimeInput(value: unknown): string {
  if (value == null || value === '') return ''
  const d = new Date(value as string)
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(11, 16)
}

export function isoDateToBr(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso
}

const PARTY_FIELD_NAMES = [
  'date', 'dateEnd', 'status', 'childrenCount', 'adultsCount', 'totalParticipants',
  'paymentOption', 'salonPrice', 'passportPackagePrice', 'passportSinglePrice',
  'passportSingleCount', 'totalPrice', 'termsAcceptedAt',
  'starttime', 'endtime',
]
const PARTY_VARIABLES = new Set(
  PARTY_FIELD_NAMES.flatMap((name) => [`festa_${name}`, `festa_${camelToSnake(name)}`]),
)

export function isFreeVariable(key: string): boolean {
  if (key.startsWith('cliente_')) return getCustomerField(key) === null
  if (key.startsWith('festa_')) return !PARTY_VARIABLES.has(key)
  return false
}

export function buildDefaultValues(party: PartyLike, contractValue?: unknown): Record<string, string> {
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
    const isDecimal = typeof value === 'object' && value !== null && 'toFixed' in value
    if (value == null || value === '' || (typeof value === 'object' && !(value instanceof Date) && !isDecimal)) continue
    const formatted = formatValue(key, value)
    result[`festa_${camelToSnake(key)}`] = formatted
    result[`festa_${key}`] = formatted
  }

  if (!result.festa_totalPrice && contractValue != null && contractValue !== '') {
    const amount = Number(String(contractValue))
    if (Number.isFinite(amount)) {
      result.festa_totalPrice = BRL.format(amount)
      result.festa_total_price = result.festa_totalPrice
    }
  }

  const startTime = utcTimeInput(party.date)
  if (startTime) result.festa_starttime = startTime
  const endTime = utcTimeInput(party.dateEnd)
  if (endTime) result.festa_endtime = endTime

  return result
}

const GENERAL_VARIABLES = new Set(['today', 'time', 'today_date', 'contrato_data'])

export function isGeneralVariable(key: string): boolean {
  return GENERAL_VARIABLES.has(key)
}

export function isDefaultVariable(key: string): boolean {
  return (
    key.startsWith('cliente_') ||
    key.startsWith('festa_') ||
    key.startsWith('contrato_') ||
    GENERAL_VARIABLES.has(key)
  )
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
  entryAmount?: { toString(): string } | string | number | null
  entryDate?: Date | string | null
  settlementAmount?: { toString(): string } | string | number | null
  settlementDate?: Date | string | null
  paymentPlan?: string | null
  paymentMethod?: string | null
  cardInstallments?: number | null
}

function formatBrl(value: unknown): string {
  if (value == null || value === '') return ''
  const amount = Number(String(value))
  return Number.isFinite(amount) ? BRL.format(amount) : ''
}

function formatUtcDate(value: unknown): string {
  if (value == null || value === '') return ''
  const d = new Date(value as string)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR', { timeZone: 'UTC' })
}


function formatToday(now: Date): string {
  return now.toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Sao_Paulo',
  })
}

function formatNowTime(now: Date): string {
  return now.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  })
}

export function buildContractValues(contract: ContractLike, now: Date = new Date()): Record<string, string> {
  const amount = contract.value == null ? NaN : Number(String(contract.value))
  const today = formatToday(now)
  return {
    today,
    time: formatNowTime(now),
    contrato_data: today,
    today_date: today,
    ...buildPaymentChoiceValues(contract),
    contrato_entrada_valor: contract.paymentStatus === 'partial' ? formatBrl(contract.entryAmount) : '',
    contrato_entrada_data: contract.paymentStatus === 'partial' ? formatUtcDate(contract.entryDate) : '',
    contrato_quitacao_valor: contract.paymentStatus === 'partial' ? formatBrl(contract.settlementAmount) : '',
    contrato_quitacao_data: contract.paymentStatus === 'partial' ? formatUtcDate(contract.settlementDate) : '',
    contrato_valor: Number.isFinite(amount) ? BRL.format(amount) : '',
    contrato_valor_extenso: Number.isFinite(amount) ? currencyToWordsPtBR(amount) : '',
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
  today: 'Data atual',
  time: 'Hora atual',
  contrato_data: 'Data do contrato',
  today_date: 'Data do contrato',
  contrato_valor: 'Valor do contrato',
  contrato_valor_extenso: 'Valor do contrato por extenso',
  contrato_entrada_valor: 'Valor da entrada',
  contrato_entrada_data: 'Data da entrada',
  contrato_quitacao_valor: 'Valor da quitação',
  contrato_quitacao_data: 'Data da quitação',
  contrato_status_pagamento: 'Status de pagamento',
  contrato_informacoes_adicionais: 'Informações adicionais',
}

export function getDefaultVariableLabel(key: string): string {
  const known = DEFAULT_VARIABLE_LABELS[key] ?? getPaymentChoiceLabel(key)
  if (known) return known
  const bare = key.replace(/^(cliente|festa|contrato)_/, '').replace(/_/g, ' ').trim()
  if (!bare) return key
  return bare.charAt(0).toUpperCase() + bare.slice(1)
}
