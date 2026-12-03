import { AsyncLocalStorage } from 'node:async_hooks'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import type { Session } from 'next-auth'
import { prisma } from '@/lib/prisma'
import type { UserRole } from '@/generated/prisma/client'

const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '')
  .replace(/\/rest\/v1\/?$/, '')
  .replace(/\/$/, '')

export const SUPABASE_ISSUER = `${SUPABASE_URL}/auth/v1`

const jwks = createRemoteJWKSet(new URL(`${SUPABASE_ISSUER}/.well-known/jwks.json`))

export type McpUser = {
  id: string
  email: string
  role: UserRole
  clientId: string | null
  expiresAt?: number
}

export async function verifySupabaseToken(
  token: string,
  options: { requireOAuthClient: boolean },
): Promise<McpUser | null> {
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: SUPABASE_ISSUER,
      audience: 'authenticated',
      algorithms: ['ES256', 'RS256'],
    })
    if (typeof payload.sub !== 'string') return null

    const clientId = typeof payload.client_id === 'string' ? payload.client_id : null
    if (options.requireOAuthClient && !clientId) return null

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, role: true },
    })
    if (!user) return null

    return { ...user, clientId, expiresAt: payload.exp }
  } catch {
    return null
  }
}

export const mcpSessionStore = new AsyncLocalStorage<Session>()

export function toSession(user: McpUser): Session {
  return {
    user: { id: user.id, username: user.email, email: user.email, role: user.role },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  }
}
