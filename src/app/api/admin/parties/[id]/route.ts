import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/authz'
import { deletePartiesCascade } from '@/lib/parties'
import { isSlotAvailable } from '@/lib/party-budget'
import { completePastParties } from '@/lib/party-completion'
import { getHolidayDates } from '@/lib/party-holidays'
import { getPartyScheduleError, wallClockFromUtcDigits } from '@/lib/party-schedule'
import { UpdatePartySchema, getParticipantsError } from '@/lib/schemas/parties'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { response: authResponse } = await requireRole(['admin'])
  if (authResponse) return authResponse

  const { id } = await params
  await completePastParties().catch((err) => console.error('[parties] complete past parties error:', err))
  const party = await prisma.party.findUnique({
    where: { id: Number(id) },
    include: { customer: true, contractTemplate: true, contract: true, _count: { select: { guests: true } } },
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

  const current = await prisma.party.findUnique({
    where: { id: Number(id) },
    select: { date: true, childrenCount: true, adultsCount: true, totalParticipants: true },
  })
  if (!current) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const newStart = new Date(parsed.data.date)
  const newEnd = parsed.data.dateEnd
    ? new Date(parsed.data.dateEnd)
    : new Date(newStart.getTime() + 4 * 60 * 60 * 1000)

  const scheduleError = getPartyScheduleError(
    wallClockFromUtcDigits(newStart, parsed.data.dateEnd ? newEnd : null),
    await getHolidayDates(),
  )
  if (scheduleError) return NextResponse.json({ error: scheduleError }, { status: 400 })

  const dayChanged = newStart.toISOString().slice(0, 10) !== current.date.toISOString().slice(0, 10)
  if (dayChanged && !(await isSlotAvailable(newStart, newEnd, Number(id)))) {
    return NextResponse.json({ error: 'Já existe uma festa agendada neste dia' }, { status: 409 })
  }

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
    include: { customer: true, contractTemplate: true, contract: true, _count: { select: { guests: true } } },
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
