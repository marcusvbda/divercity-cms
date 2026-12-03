export const PARTY_MAX_DURATION_MINUTES = 3 * 60

const REGULAR_DAY_WINDOW = { start: 11 * 60, end: 21 * 60 + 30 }
const SUNDAY_OR_HOLIDAY_WINDOW = { start: 13 * 60, end: 19 * 60 + 30 }

export type PartyWallClock = {
  dateStr: string
  startMinutes: number
  endMinutes: number | null
}

function formatMinutes(total: number): string {
  const hours = Math.floor(total / 60)
  const minutes = total % 60
  return minutes === 0 ? `${hours}h` : `${hours}h${String(minutes).padStart(2, '0')}`
}

export function wallClockFromUtcDigits(start: Date, end?: Date | null): PartyWallClock {
  const minutesOf = (d: Date) => d.getUTCHours() * 60 + d.getUTCMinutes()
  return {
    dateStr: start.toISOString().slice(0, 10),
    startMinutes: minutesOf(start),
    endMinutes: end ? minutesOf(end) : null,
  }
}

export function wallClockInParkTimezone(start: Date, durationMinutes: number): PartyWallClock {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(start)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  const startMinutes = Number(get('hour')) * 60 + Number(get('minute'))
  return {
    dateStr: `${get('year')}-${get('month')}-${get('day')}`,
    startMinutes,
    endMinutes: startMinutes + durationMinutes,
  }
}

export function getPartyScheduleError(
  schedule: PartyWallClock,
  holidays: ReadonlySet<string> = new Set(),
): string | null {
  const { dateStr, startMinutes } = schedule
  const endMinutes = schedule.endMinutes ?? startMinutes + PARTY_MAX_DURATION_MINUTES

  if (endMinutes - startMinutes > PARTY_MAX_DURATION_MINUTES) {
    return 'A festa pode durar no máximo 3 horas'
  }

  const isSunday = new Date(`${dateStr}T00:00:00.000Z`).getUTCDay() === 0
  const isSundayOrHoliday = isSunday || holidays.has(dateStr)
  const window = isSundayOrHoliday ? SUNDAY_OR_HOLIDAY_WINDOW : REGULAR_DAY_WINDOW
  const dayLabel = isSundayOrHoliday ? 'aos domingos e feriados' : 'de segunda a sábado'

  if (startMinutes < window.start) {
    return `Festas ${dayLabel} não podem começar antes das ${formatMinutes(window.start)}`
  }
  if (endMinutes > window.end) {
    return `Festas ${dayLabel} não podem terminar após as ${formatMinutes(window.end)}`
  }
  return null
}
