import { createMcpHandler, withMcpAuth } from 'mcp-handler'
import type { AuthInfo } from '@modelcontextprotocol/server'
import { verifySupabaseToken } from '@/lib/mcp/auth'
import { registerAdminTools } from '@/lib/mcp/tools'

const handler = createMcpHandler(registerAdminTools, {
  serverInfo: { name: 'Divercity Admin', version: '0.1.0' },
  instructions:
    'Administração do Divercity Park: festas e agenda, contratos, clientes e modelos de contrato. Comece por list_parties para ver a agenda e os ids. Datas de festa são relógio local com sufixo Z, sem conversão de fuso. Esta conexão não exclui, cancela nem assina nada: isso só é feito no painel.',
})

async function verifyToken(_req: Request, bearerToken?: string): Promise<AuthInfo | undefined> {
  if (!bearerToken) return undefined

  const user = await verifySupabaseToken(bearerToken, { requireOAuthClient: true })
  if (!user || user.role !== 'admin' || !user.clientId) return undefined

  return {
    token: bearerToken,
    clientId: user.clientId,
    scopes: [],
    expiresAt: user.expiresAt,
    extra: { userId: user.id, email: user.email, role: user.role },
  }
}

const authenticatedHandler = withMcpAuth(handler, verifyToken, {
  required: true,
  resourceMetadataPath: '/.well-known/oauth-protected-resource/api/mcp',
})

export { authenticatedHandler as GET, authenticatedHandler as POST }
