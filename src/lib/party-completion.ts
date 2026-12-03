import { prisma } from '@/lib/prisma'

const PARK_TIMEZONE = 'America/Sao_Paulo'

export function getParkTodayStart(now: Date = new Date()): Date {
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: PARK_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
  return new Date(`${day}T00:00:00.000Z`)
}

export function getParkTomorrowStart(now: Date = new Date()): Date {
  return new Date(getParkTodayStart(now).getTime() + 24 * 60 * 60 * 1000)
}

export async function completePastParties(
  now: Date = new Date()
): Promise<number> {
  const { count } = await prisma.party.updateMany({
    where: { status: 'confirmed', date: { lt: getParkTodayStart(now) } },
    data: { status: 'completed' },
  })
  return count
}
