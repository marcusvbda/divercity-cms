import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/authz'
import { deletePartiesCascade } from '@/lib/parties'
import { UpdatePartySchema, getParticipantsError } from '@/lib/schemas/parties'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { response: authResponse } = await requireRole(['admin'])
  if (authResponse) return authResponse

  const { id } = await params
  const party = await prisma.party.findUnique({
    where: { id: Number(id) },
    include: { customer: true, contractTemplate: true, contract: true },
  })
  if (!party) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(party)
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { response: authResponse } = await requireRole(['admin'])
  if (authResponse) return authResponse

  const { id } = await params
  const body = await req.json()
  const parsed = UpdatePartySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const partyData = parsed.data

  const participantsError = getParticipantsError(partyData.childrenCount, partyData.adultsCount)
  if (participantsError) return NextResponse.json({ error: participantsError }, { status: 400 })

  const newStart = new Date(parsed.data.date)
  const newEnd = parsed.data.dateEnd
    ? new Date(parsed.data.dateEnd)
    : new Date(newStart.getTime() + 4 * 60 * 60 * 1000)

  const confirmedParties = await prisma.party.findMany({
    where: { status: 'confirmed', id: { not: Number(id) } },
    select: { id: true, date: true, dateEnd: true },
  })
  const conflict = confirmedParties.some(p => {
    const pStart = new Date(p.date)
    const pEnd = p.dateEnd ? new Date(p.dateEnd) : new Date(pStart.getTime() + 4 * 60 * 60 * 1000)
    return newStart < pEnd && newEnd > pStart
  })
  if (conflict) {
    return NextResponse.json({ error: 'Conflito com festa já confirmada neste horário' }, { status: 409 })
  }

  const current = await prisma.party.findUnique({
    where: { id: Number(id) },
    select: { childrenCount: true, adultsCount: true, totalParticipants: true },
  })
  if (!current) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const nextChildren = partyData.childrenCount === undefined ? current.childrenCount : partyData.childrenCount
  const nextAdults = partyData.adultsCount === undefined ? current.adultsCount : partyData.adultsCount
  const previousTotal = (current.childrenCount ?? 0) + (current.adultsCount ?? 0)
  const syncTotal =
    (nextChildren !== current.childrenCount || nextAdults !== current.adultsCount) &&
    (current.totalParticipants == null || current.totalParticipants === previousTotal)

  const party = await prisma.party.update({
    where: { id: Number(id) },
    data: {
      ...partyData,
      ...(syncTotal && { totalParticipants: (nextChildren ?? 0) + (nextAdults ?? 0) }),
    },
    include: { customer: true, contractTemplate: true, contract: true },
  })
  return NextResponse.json(party)
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { response } = await requireRole(['admin'])
  if (response) return response

  const id = Number((await params).id)
  if (!Number.isInteger(id)) return NextResponse.json({ error: 'Festa não encontrada' }, { status: 404 })

  const result = await prisma.$transaction(async (tx) => {
    const party = await tx.party.findUnique({ where: { id }, select: { status: true } })
    if (!party) return 'not_found' as const
    if (party.status !== 'cancelled') return 'not_cancelled' as const
    await deletePartiesCascade(tx, [id])
    return 'deleted' as const
  })

  if (result === 'not_found') return NextResponse.json({ error: 'Festa não encontrada' }, { status: 404 })
  if (result === 'not_cancelled') {
    return NextResponse.json({ error: 'Só festas canceladas podem ser excluídas' }, { status: 409 })
  }
  return NextResponse.json({ success: true })
}
