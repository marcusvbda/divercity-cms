import { z } from 'zod'
import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/authz'
import { prisma } from '@/lib/prisma'

const BodySchema = z.object({ status: z.enum(['draft', 'pending', 'signed']) })

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { response } = await requireRole(['admin'])
  if (response) return response

  const contractId = Number((await params).id)
  if (!Number.isInteger(contractId)) return NextResponse.json({ error: 'Contrato não encontrado' }, { status: 404 })

  const parsed = BodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Status inválido' }, { status: 400 })

  const existing = await prisma.contract.findUnique({ where: { id: contractId } })
  if (!existing) return NextResponse.json({ error: 'Contrato não encontrado' }, { status: 404 })

  const updated = await prisma.contract.update({
    where: { id: contractId },
    data: { status: parsed.data.status },
  })
  return NextResponse.json(updated)
}
