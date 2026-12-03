import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/authz'

export async function GET() {
  const { response: authResponse } = await requireRole(['admin'])
  if (authResponse) return authResponse

  const contracts = await prisma.contract.findMany({
    include: {
      party: { include: { customer: true, contractTemplate: true } },
    },
    orderBy: { party: { date: 'asc' } },
  })
  return NextResponse.json({ data: contracts })
}
