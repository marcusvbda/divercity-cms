import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/authz'

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { response: authResponse } = await requireRole(['admin'])
  if (authResponse) return authResponse

  const { id } = await params
  const existing = await prisma.contract.findUnique({ where: { id: Number(id) } })
  if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  if (existing.clientToken) {
    return NextResponse.json({ clientToken: existing.clientToken })
  }

  const contract = await prisma.contract.update({
    where: { id: Number(id) },
    data: { clientToken: crypto.randomUUID() },
  })
  return NextResponse.json({ clientToken: contract.clientToken })
}
