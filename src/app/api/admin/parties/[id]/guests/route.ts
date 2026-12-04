import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/authz'
import { MAX_PARTICIPANTS } from '@/lib/contract-defaults'
import { GuestSchema } from '@/lib/schemas/parties'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { response } = await requireRole(['admin'])
  if (response) return response

  const partyId = Number((await params).id)
  if (!Number.isInteger(partyId))
    return NextResponse.json({ error: 'Festa não encontrada' }, { status: 404 })

  const party = await prisma.party.findUnique({
    where: { id: partyId },
    select: { id: true },
  })
  if (!party)
    return NextResponse.json({ error: 'Festa não encontrada' }, { status: 404 })

  const guests = await prisma.guest.findMany({
    where: { partyId },
    orderBy: { createdAt: 'asc' },
  })
  return NextResponse.json({
    guests,
    total: guests.length,
    limit: MAX_PARTICIPANTS,
  })
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { response } = await requireRole(['admin'])
  if (response) return response

  const partyId = Number((await params).id)
  if (!Number.isInteger(partyId))
    return NextResponse.json({ error: 'Festa não encontrada' }, { status: 404 })

  const parsed = GuestSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success)
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })

  const party = await prisma.party.findUnique({
    where: { id: partyId },
    select: { id: true },
  })
  if (!party)
    return NextResponse.json({ error: 'Festa não encontrada' }, { status: 404 })

  const count = await prisma.guest.count({ where: { partyId } })
  if (count >= MAX_PARTICIPANTS) {
    return NextResponse.json(
      { error: `Limite de ${MAX_PARTICIPANTS} participantes atingido` },
      { status: 409 }
    )
  }

  const guest = await prisma.guest.create({
    data: { partyId, name: parsed.data.name, type: parsed.data.type },
  })
  return NextResponse.json(guest, { status: 201 })
}
