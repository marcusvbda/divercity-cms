import { NextRequest, NextResponse } from 'next/server'
import { verifySupabaseToken } from '@/lib/mcp/auth'

export async function GET(req: NextRequest) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

  const user = await verifySupabaseToken(token, { requireOAuthClient: false })
  return NextResponse.json({ eligible: user?.role === 'admin' })
}
