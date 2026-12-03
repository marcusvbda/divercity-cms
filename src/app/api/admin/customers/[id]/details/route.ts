import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/authz'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { response: authResponse } = await requireRole(['admin'])
  if (authResponse) return authResponse

  const { id } = await params
  const customerId = Number(id)
  if (!Number.isInteger(customerId)) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    include: {
      parties: {
        where: { contract: { isNot: null } },
        orderBy: { date: 'desc' },
        include: { contract: true, contractTemplate: true },
      },
    },
  })
  if (!customer) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const { parties, ...rest } = customer
  return NextResponse.json({ ...rest, parties })
}
