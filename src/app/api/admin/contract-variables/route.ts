import { NextResponse } from 'next/server'
import { getDefaultVariableLabel } from '@/lib/contract-defaults'
import { PAYMENT_CHOICE_VARIABLES } from '@/lib/payment-choice'
import { requireRole } from '@/lib/authz'

const GERAIS_KEYS = ['today', 'time']

const CLIENTE_KEYS = [
  'cliente_name',
  'cliente_cpf',
  'cliente_rg',
  'cliente_email',
  'cliente_phone',
  'cliente_endereco',
  'cliente_numero',
  'cliente_complemento',
  'cliente_bairro',
  'cliente_cep',
  'cliente_cidade',
  'cliente_estado',
]

const FESTA_KEYS = [
  'festa_date',
  'festa_starttime',
  'festa_endtime',
  'festa_children_count',
  'festa_adults_count',
  'festa_total_participants',
]

const CONTRATO_KEYS = [
  'contrato_valor',
  'contrato_valor_extenso',
  'contrato_entrada_valor',
  'contrato_entrada_data',
  'contrato_quitacao_valor',
  'contrato_quitacao_data',
  'contrato_informacoes_adicionais',
  ...PAYMENT_CHOICE_VARIABLES,
]

function toItems(keys: string[]) {
  return keys.map((key) => ({
    key,
    variable: `{{${key}}}`,
    label: getDefaultVariableLabel(key),
  }))
}

export async function GET() {
  const { response: authResponse } = await requireRole(['admin'])
  if (authResponse) return authResponse

  return NextResponse.json({
    gerais: toItems(GERAIS_KEYS),
    cliente: toItems(CLIENTE_KEYS),
    festa: toItems(FESTA_KEYS),
    contrato: toItems(CONTRATO_KEYS),
  })
}
