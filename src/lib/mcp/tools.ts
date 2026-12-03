import { z } from 'zod'
import type {
  AuthInfo,
  CallToolResult,
  McpServer,
  ServerContext,
  StandardSchemaWithJSON,
} from '@modelcontextprotocol/server'
import { callRoute, type RouteCall } from '@/lib/mcp/call-route'
import { mcpSessionStore, toSession, type McpUser } from '@/lib/mcp/auth'
import {
  ContractFieldValuesSchema,
  CreatePartySchema,
  CustomerSchema,
  UpdateContractPaymentSchema,
  UpdatePartySchema,
} from '@/lib/schemas/parties'
import { GET as listParties, POST as createParty } from '@/app/api/admin/parties/route'
import { GET as getParty, PUT as updateParty } from '@/app/api/admin/parties/[id]/route'
import { PATCH as patchPartyStatus } from '@/app/api/admin/parties/[id]/status/route'
import { GET as listCustomers, POST as createCustomer } from '@/app/api/admin/customers/route'
import { GET as getCustomer, PUT as updateCustomer } from '@/app/api/admin/customers/[id]/route'
import { GET as listContracts } from '@/app/api/admin/contracts/route'
import { GET as getContract, PUT as updateContract } from '@/app/api/admin/contracts/[id]/route'
import { PATCH as patchContractPayment } from '@/app/api/admin/contracts/[id]/payment/route'
import { PATCH as patchContractStatus } from '@/app/api/admin/contracts/[id]/status/route'
import { POST as applyContractTemplate } from '@/app/api/admin/contracts/[id]/apply-template/route'
import { POST as generateClientToken } from '@/app/api/admin/contracts/[id]/generate-token/route'
import { POST as toggleClientLink } from '@/app/api/admin/contracts/[id]/toggle-link/route'
import { POST as markContractSent } from '@/app/api/admin/contracts/[id]/mark-sent/route'
import { GET as listContractTemplates } from '@/app/api/admin/contract-templates/route'
import { GET as getContractTemplate } from '@/app/api/admin/contract-templates/[id]/route'

const RATE_LIMIT_PER_MINUTE = 120
const MAX_RESULT_CHARS = 60_000

const callsByUser = new Map<string, number[]>()

function isRateLimited(userId: string): boolean {
  const now = Date.now()
  const recent = (callsByUser.get(userId) ?? []).filter((at) => now - at < 60_000)
  recent.push(now)
  callsByUser.set(userId, recent)
  return recent.length > RATE_LIMIT_PER_MINUTE
}

function textResult(text: string, isError = false): CallToolResult {
  return { content: [{ type: 'text', text }], isError }
}

function userFromAuth(authInfo: AuthInfo | undefined): McpUser | null {
  const extra = authInfo?.extra as { userId?: string; email?: string; role?: McpUser['role'] } | undefined
  if (!extra?.userId || !extra.email || extra.role !== 'admin') return null
  return { id: extra.userId, email: extra.email, role: extra.role, clientId: authInfo?.clientId ?? null }
}

type LooseRegisterTool = (
  name: string,
  config: {
    title: string
    description: string
    inputSchema: StandardSchemaWithJSON
    annotations: { readOnlyHint: boolean; destructiveHint: boolean; idempotentHint: boolean }
  },
  callback: (args: unknown, ctx: ServerContext) => Promise<CallToolResult>,
) => unknown

type ToolConfig<S extends z.ZodObject> = {
  title: string
  description: string
  inputSchema: S
  readOnly?: boolean
  idempotent?: boolean
}

function register<S extends z.ZodObject>(
  server: McpServer,
  name: string,
  config: ToolConfig<S>,
  buildCall: (args: z.infer<S>) => { handler: Parameters<typeof callRoute>[0]; call: RouteCall },
  format?: (data: unknown) => unknown,
) {
  const registerTool = server.registerTool.bind(server) as unknown as LooseRegisterTool
  registerTool(
    name,
    {
      title: config.title,
      description: config.description,
      inputSchema: config.inputSchema,
      annotations: {
        readOnlyHint: config.readOnly ?? false,
        destructiveHint: false,
        idempotentHint: config.idempotent ?? config.readOnly ?? false,
      },
    },
    async (args, ctx) => {
      const user = userFromAuth(ctx.http?.authInfo)
      if (!user) return textResult('Não autenticado ou sem permissão de administrador.', true)
      if (isRateLimited(user.id)) return textResult('Limite de chamadas por minuto excedido. Tente novamente em instantes.', true)

      console.info(JSON.stringify({ event: 'mcp_tool', tool: name, userId: user.id, clientId: user.clientId }))

      const { handler, call } = buildCall(args as z.infer<S>)
      const result = await mcpSessionStore.run(toSession(user), () => callRoute(handler, call))

      const data = result.ok && format ? format(result.data) : result.data
      const text = typeof data === 'string' ? data : JSON.stringify(data)
      const clipped =
        text.length > MAX_RESULT_CHARS
          ? `${text.slice(0, MAX_RESULT_CHARS)}\n[resultado truncado: use filtros ou paginação]`
          : text
      return textResult(result.ok ? clipped : `Erro ${result.status}: ${clipped}`, !result.ok)
    },
  )
}

const id = z.number().int().positive()
const page = z.number().int().positive().optional().describe('Página, começando em 1.')
const perPage = z.number().int().min(1).max(100).optional().describe('Itens por página (máximo 100).')

const WALL_CLOCK_NOTE =
  'Datas e horários de festa são gravados como relógio local com sufixo Z: 14:00 no salão é "2026-12-12T14:00:00.000Z". Não converta fuso.'

export function registerAdminTools(server: McpServer) {
  register(
    server,
    'list_parties',
    {
      title: 'Listar festas',
      description:
        'Lista as festas da agenda com cliente, modelo de contrato e contrato (status, valor, pagamento). Filtre por status, nome do cliente ou data. Use os ids retornados nas outras ferramentas.',
      readOnly: true,
      inputSchema: z.object({
        page,
        perPage,
        status: z.enum(['pending', 'confirmed', 'completed', 'cancelled']).optional(),
        customerName: z.string().optional().describe('Trecho do nome do cliente.'),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Dia no formato AAAA-MM-DD.'),
        sort: z.enum(['date', 'status']).optional(),
        dir: z.enum(['asc', 'desc']).optional(),
      }),
    },
    (args) => ({
      handler: listParties,
      call: { method: 'GET', path: '/api/admin/parties', query: args, omitKeys: ['body'] },
    }),
  )

  register(
    server,
    'get_party',
    {
      title: 'Ver festa',
      description: 'Retorna uma festa com cliente, modelo e contrato, incluindo quantidade de crianças e adultos.',
      readOnly: true,
      inputSchema: z.object({ id }),
    },
    ({ id }) => ({
      handler: getParty,
      call: { method: 'GET', path: `/api/admin/parties/${id}`, params: { id: String(id) }, omitKeys: ['body'] },
    }),
  )

  register(
    server,
    'create_party',
    {
      title: 'Criar festa',
      description: `Cria uma festa e o contrato dela. Exige customerId (use list_customers), data, hora e os dados de valor e pagamento em "contract". contractTemplateId (use list_contract_templates) é opcional: sem ele o modelo é escolhido depois, quando o cliente preencher o link. Recusa se o horário conflitar com outra festa. ${WALL_CLOCK_NOTE}`,
      inputSchema: CreatePartySchema.omit({ status: true }),
    },
    (args) => ({ handler: createParty, call: { method: 'POST', path: '/api/admin/parties', body: args, omitKeys: ['body'] } }),
  )

  register(
    server,
    'update_party',
    {
      title: 'Editar festa',
      description: `Altera cliente, modelo, data, horário e quantidade de crianças/adultos de uma festa. Envie todos os campos obrigatórios (use get_party antes). Não altera o status. ${WALL_CLOCK_NOTE}`,
      idempotent: true,
      inputSchema: UpdatePartySchema.extend({ id }),
    },
    ({ id, ...body }) => ({
      handler: updateParty,
      call: { method: 'PUT', path: `/api/admin/parties/${id}`, params: { id: String(id) }, body, omitKeys: ['body'] },
    }),
  )

  register(
    server,
    'set_party_status',
    {
      title: 'Mudar status da festa',
      description:
        'Alterna a festa entre pendente e confirmada. Confirmar recusa horário já ocupado. Cancelar não está disponível por aqui.',
      idempotent: true,
      inputSchema: z.object({ id, status: z.enum(['pending', 'confirmed']) }),
    },
    ({ id, status }) => ({
      handler: patchPartyStatus,
      call: { method: 'PATCH', path: `/api/admin/parties/${id}/status`, params: { id: String(id) }, body: { status } },
    }),
  )

  register(
    server,
    'list_customers',
    {
      title: 'Listar clientes',
      description: 'Busca clientes por nome ou CPF. Retorna dados pessoais, então use só o necessário.',
      readOnly: true,
      inputSchema: z.object({
        search: z.string().optional().describe('Trecho do nome ou do CPF.'),
        page,
        perPage,
      }),
    },
    (args) => ({ handler: listCustomers, call: { method: 'GET', path: '/api/admin/customers', query: args } }),
  )

  register(
    server,
    'get_customer',
    {
      title: 'Ver cliente',
      description: 'Retorna os dados cadastrais de um cliente.',
      readOnly: true,
      inputSchema: z.object({ id }),
    },
    ({ id }) => ({
      handler: getCustomer,
      call: { method: 'GET', path: `/api/admin/customers/${id}`, params: { id: String(id) } },
    }),
  )

  register(
    server,
    'create_customer',
    {
      title: 'Criar cliente',
      description: 'Cadastra um cliente. Só o nome é obrigatório. CPF, se informado, com 11 dígitos, só números; recusa CPF já cadastrado.',
      inputSchema: CustomerSchema,
    },
    (args) => ({ handler: createCustomer, call: { method: 'POST', path: '/api/admin/customers', body: args } }),
  )

  register(
    server,
    'update_customer',
    {
      title: 'Editar cliente',
      description: 'Substitui os dados de um cliente. Envie todos os campos (use get_customer antes).',
      idempotent: true,
      inputSchema: CustomerSchema.extend({ id }),
    },
    ({ id, ...body }) => ({
      handler: updateCustomer,
      call: { method: 'PUT', path: `/api/admin/customers/${id}`, params: { id: String(id) }, body },
    }),
  )

  register(
    server,
    'list_contracts',
    {
      title: 'Listar contratos',
      description: 'Lista todos os contratos com a festa e o cliente, sem o texto do contrato.',
      readOnly: true,
      inputSchema: z.object({}),
    },
    () => ({ handler: listContracts, call: { method: 'GET', path: '/api/admin/contracts', omitKeys: ['body'] } }),
  )

  register(
    server,
    'get_contract',
    {
      title: 'Ver contrato',
      description:
        'Retorna um contrato com o texto, os valores das variáveis, status, pagamento, token e se o link do cliente está aberto. O id é o do contrato, não o da festa.',
      readOnly: true,
      inputSchema: z.object({ id }),
    },
    ({ id }) => ({
      handler: getContract,
      call: { method: 'GET', path: `/api/admin/contracts/${id}`, params: { id: String(id) } },
    }),
  )

  register(
    server,
    'update_contract_variables',
    {
      title: 'Preencher variáveis do contrato',
      description:
        'Define os valores das variáveis personalizadas do contrato (as que não são do cliente nem da festa). Substitui o conjunto inteiro: envie também as já preenchidas. Recusa contrato assinado.',
      idempotent: true,
      inputSchema: z.object({ id, fieldValues: ContractFieldValuesSchema }),
    },
    ({ id, fieldValues }) => ({
      handler: updateContract,
      call: { method: 'PUT', path: `/api/admin/contracts/${id}`, params: { id: String(id) }, body: { fieldValues } },
    }),
  )

  register(
    server,
    'update_contract_payment',
    {
      title: 'Atualizar valor e pagamento',
      description:
        'Define valor, status de pagamento (unpaid, partial, paid), forma de pagamento e, no pagamento parcial, entrada e quitação. Parcial exige additionalInfo, as duas datas (AAAA-MM-DD) e os dois valores. Contrato assinado só aceita mudar o status de pagamento.',
      idempotent: true,
      inputSchema: z.object({ id, ...UpdateContractPaymentSchema.shape }),
    },
    ({ id, ...body }) => ({
      handler: patchContractPayment,
      call: { method: 'PATCH', path: `/api/admin/contracts/${id}/payment`, params: { id: String(id) }, body },
    }),
  )

  register(
    server,
    'set_contract_status',
    {
      title: 'Mudar status do contrato',
      description: 'Alterna o contrato entre rascunho e pendente. Marcar como assinado só é possível pelo painel.',
      idempotent: true,
      inputSchema: z.object({ id, status: z.enum(['draft', 'pending']) }),
    },
    ({ id, status }) => ({
      handler: patchContractStatus,
      call: { method: 'PATCH', path: `/api/admin/contracts/${id}/status`, params: { id: String(id) }, body: { status } },
    }),
  )

  register(
    server,
    'apply_contract_template',
    {
      title: 'Aplicar modelo ao contrato',
      description:
        'Troca o texto do contrato pelo de outro modelo, mantendo as variáveis já preenchidas. Recusa contrato assinado ou cancelado.',
      idempotent: true,
      inputSchema: z.object({ id, templateId: id }),
    },
    ({ id, templateId }) => ({
      handler: applyContractTemplate,
      call: {
        method: 'POST',
        path: `/api/admin/contracts/${id}/apply-template`,
        params: { id: String(id) },
        body: { templateId },
        omitKeys: ['body'],
      },
    }),
  )

  register(
    server,
    'generate_client_link',
    {
      title: 'Gerar link do cliente',
      description:
        'Retorna o link que o cliente usa para conferir e preencher o contrato. O link só funciona com o acesso aberto: veja get_contract e use toggle_client_link ou mark_contract_sent.',
      idempotent: true,
      inputSchema: z.object({ id }),
    },
    ({ id }) => ({
      handler: generateClientToken,
      call: { method: 'POST', path: `/api/admin/contracts/${id}/generate-token`, params: { id: String(id) } },
    }),
    (data) => {
      const token = (data as { clientToken?: string }).clientToken
      const origin = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '')
      return { clientToken: token, url: token && origin ? `${origin}/c/${token}` : null }
    },
  )

  register(
    server,
    'toggle_client_link',
    {
      title: 'Abrir ou fechar link do cliente',
      description: 'Inverte o acesso do cliente ao link do contrato e retorna o novo estado.',
      inputSchema: z.object({ id }),
    },
    ({ id }) => ({
      handler: toggleClientLink,
      call: { method: 'POST', path: `/api/admin/contracts/${id}/toggle-link`, params: { id: String(id) } },
    }),
  )

  register(
    server,
    'mark_contract_sent',
    {
      title: 'Marcar contrato como enviado',
      description:
        'Registra a data de envio e abre o link do cliente. Não envia nada: o envio por WhatsApp é feito à parte.',
      idempotent: true,
      inputSchema: z.object({ id }),
    },
    ({ id }) => ({
      handler: markContractSent,
      call: { method: 'POST', path: `/api/admin/contracts/${id}/mark-sent`, params: { id: String(id) } },
    }),
  )

  register(
    server,
    'list_contract_templates',
    {
      title: 'Listar modelos de contrato',
      description: 'Lista os modelos de contrato (nome e variáveis), sem o texto.',
      readOnly: true,
      inputSchema: z.object({ search: z.string().optional(), page, perPage }),
    },
    (args) => ({
      handler: listContractTemplates,
      call: { method: 'GET', path: '/api/admin/contract-templates', query: args, omitKeys: ['body'] },
    }),
  )

  register(
    server,
    'get_contract_template',
    {
      title: 'Ver modelo de contrato',
      description: 'Retorna um modelo com o texto completo e as variáveis.',
      readOnly: true,
      inputSchema: z.object({ id }),
    },
    ({ id }) => ({
      handler: getContractTemplate,
      call: { method: 'GET', path: `/api/admin/contract-templates/${id}`, params: { id: String(id) } },
    }),
  )
}
