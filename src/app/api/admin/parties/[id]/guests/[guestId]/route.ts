import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/authz'

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; guestId: string }> }
) {
  const { response } = await requireRole(['admin'])
  if (response) return response

  const { id, guestId } = await params
  const partyId = Number(id)
  const guestNumber = Number(guestId)
  if (!Number.isInteger(partyId) || !Number.isInteger(guestNumber)) {
    return NextResponse.json(
      { error: 'Convidado não encontrado' },
      { status: 404 }
    )
  }

  const guest = await prisma.guest.findUnique({ where: { id: guestNumber } })
  if (!guest || guest.partyId !== partyId) {
    return NextResponse.json(
      { error: 'Convidado não encontrado' },
      { status: 404 }
    )
  }

  await prisma.guest.delete({ where: { id: guest.id } })
  return NextResponse.json({ success: true })
}
