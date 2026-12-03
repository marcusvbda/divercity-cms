import { z } from 'zod'
import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/authz'
import { prisma } from '@/lib/prisma'
import { isSlotAvailable } from '@/lib/party-budget'
import { getParkTodayStart, getParkTomorrowStart } from '@/lib/party-completion'

const BodySchema = z.object({ status: z.enum(['pending', 'confirmed', 'completed', 'cancelled']) })

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { response } = await requireRole(['admin'])
  if (response) return response

  const partyId = Number((await params).id)
  if (!Number.isInteger(partyId)) return NextResponse.json({ error: 'Festa não encontrada' }, { status: 404 })

  const parsed = BodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Status inválido' }, { status: 400 })

  const party = await prisma.party.findUnique({ where: { id: partyId } })
  if (!party) return NextResponse.json({ error: 'Festa não encontrada' }, { status: 404 })

  if (parsed.data.status === 'completed' && party.date >= getParkTomorrowStart()) {
    return NextResponse.json({ error: 'A festa ainda não aconteceu' }, { status: 400 })
  }
  if (parsed.data.status === 'confirmed' && party.date < getParkTodayStart()) {
    return NextResponse.json(
      { error: 'Esta festa já passou. Use o status "Realizada".' },
      { status: 400 },
    )
  }

  if (party.status === 'cancelled' && parsed.data.status !== 'cancelled') {
    const end = party.dateEnd ?? new Date(party.date.getTime() + 4 * 60 * 60 * 1000)
    if (!(await isSlotAvailable(party.date, end, party.id))) {
      return NextResponse.json(
        { error: 'O horário desta festa já foi ocupado por outra festa. Não é possível reativá-la.' },
        { status: 409 },
      )
    }
  }

  const updated = await prisma.party.update({
    where: { id: partyId },
    data: { status: parsed.data.status },
    include: { customer: true, contractTemplate: true, contract: true },
  })
  return NextResponse.json(updated)
}
