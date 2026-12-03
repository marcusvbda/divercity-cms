import { NextRequest, NextResponse } from 'next/server'
import type { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/prisma'
import { CreatePartySchema, getParticipantsError, getPartialPaymentErrors } from '@/lib/schemas/parties'
import { requireRole } from '@/lib/authz'
import { isSlotAvailable } from '@/lib/party-budget'
import { completePastParties } from '@/lib/party-completion'
import { getHolidayDates } from '@/lib/party-holidays'
import { getPartyScheduleError, wallClockFromUtcDigits } from '@/lib/party-schedule'

export async function GET(req: NextRequest) {
  const { response: authResponse } = await requireRole(['admin'])
  if (authResponse) return authResponse

  await completePastParties().catch((err) => console.error('[parties] complete past parties error:', err))

  const page = Number(req.nextUrl.searchParams.get('page') ?? '1')
  const perPage = Math.min(Number(req.nextUrl.searchParams.get('perPage') ?? '15'), 100)
  const status = req.nextUrl.searchParams.get('status')
  const customerName = req.nextUrl.searchParams.get('customerName')
  const dateParam = req.nextUrl.searchParams.get('date')
  const sort = req.nextUrl.searchParams.get('sort') ?? 'date'
  const dir = (req.nextUrl.searchParams.get('dir') ?? 'asc') as 'asc' | 'desc'

  const allowedSort: Record<string, boolean> = { date: true, status: true }
  const orderBy = allowedSort[sort] ? { [sort]: dir } : { date: 'asc' as const }

  const conditions: Prisma.PartyWhereInput[] = []
  if (status) conditions.push({ status: status as 'pending' | 'confirmed' | 'completed' | 'cancelled' })
  if (customerName) conditions.push({ customer: { name: { contains: customerName, mode: 'insensitive' } } })
  if (dateParam) {
    const dayStart = new Date(`${dateParam}T00:00:00.000Z`)
    if (!Number.isNaN(dayStart.getTime())) {
      const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000)
      conditions.push({ date: { gte: dayStart, lt: dayEnd } })
    }
  }
  const where: Prisma.PartyWhereInput | undefined = conditions.length > 0 ? { AND: conditions } : undefined

  const [data, total] = await Promise.all([
    prisma.party.findMany({
      where,
      include: { customer: true, contractTemplate: true, contract: true, _count: { select: { guests: true } } },
      orderBy,
      skip: (page - 1) * perPage,
      take: perPage,
    }),
    prisma.party.count({ where }),
  ])

  return NextResponse.json({
    data,
    pagination: { page, perPage, total, totalPages: Math.ceil(total / perPage) },
  })
}

export async function POST(req: NextRequest) {
  const { response: authResponse } = await requireRole(['admin'])
  if (authResponse) return authResponse

  const body = await req.json()
  const parsed = CreatePartySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const { contract: contractInput, ...partyData } = parsed.data

  const partialErrors = getPartialPaymentErrors(contractInput)
  const firstPartialError = Object.values(partialErrors)[0]
  if (firstPartialError) return NextResponse.json({ error: firstPartialError }, { status: 400 })

  const participantsError = getParticipantsError(partyData.childrenCount, partyData.adultsCount)
  if (participantsError) return NextResponse.json({ error: participantsError }, { status: 400 })

  const newStart = new Date(parsed.data.date)
  const newEnd = parsed.data.dateEnd
    ? new Date(parsed.data.dateEnd)
    : new Date(newStart.getTime() + 4 * 60 * 60 * 1000)

  const scheduleError = getPartyScheduleError(
    wallClockFromUtcDigits(newStart, parsed.data.dateEnd ? newEnd : null),
    await getHolidayDates(),
  )
  if (scheduleError) return NextResponse.json({ error: scheduleError }, { status: 400 })

  if (!(await isSlotAvailable(newStart, newEnd))) {
    return NextResponse.json({ error: 'Já existe uma festa agendada neste dia' }, { status: 409 })
  }

  const template = parsed.data.contractTemplateId
    ? await prisma.contractTemplate.findUnique({ where: { id: parsed.data.contractTemplateId } })
    : null
  if (parsed.data.contractTemplateId && !template) {
    return NextResponse.json({ error: 'Template not found' }, { status: 404 })
  }

  const fieldValues: Record<string, string> = {}
  template?.variables.forEach((v) => {
    fieldValues[v] = ''
  })

  const party = await prisma.$transaction(async (tx) => {
    const hasParticipants = partyData.childrenCount != null || partyData.adultsCount != null
    const newParty = await tx.party.create({
      data: {
        ...partyData,
        ...(hasParticipants && {
          totalParticipants: (partyData.childrenCount ?? 0) + (partyData.adultsCount ?? 0),
        }),
      },
    })
    await tx.contract.create({
      data: {
        partyId: newParty.id,
        body: template?.body ?? '',
        fieldValues,
        status: 'draft',
        value: contractInput.value,
        paymentStatus: contractInput.paymentStatus,
        additionalInfo: contractInput.additionalInfo || null,
        ...(contractInput.paymentStatus === 'partial'
          ? {
              entryAmount: contractInput.entryAmount,
              entryDate: new Date(`${contractInput.entryDate}T00:00:00.000Z`),
              settlementAmount: contractInput.settlementAmount,
              settlementDate: new Date(`${contractInput.settlementDate}T00:00:00.000Z`),
            }
          : {}),
      },
    })
    return tx.party.findUnique({
      where: { id: newParty.id },
      include: { customer: true, contractTemplate: true, contract: true },
    })
  })

  return NextResponse.json(party, { status: 201 })
}
