import { getBotConfig } from '@/lib/bot-config'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export async function getHolidayDates(): Promise<Set<string>> {
  try {
    const { FERIADOS } = await getBotConfig()
    return new Set(
      FERIADOS.split(',')
        .map((token) => token.trim())
        .filter((token) => ISO_DATE.test(token)),
    )
  } catch (err) {
    console.error('Falha ao carregar feriados', err)
    return new Set()
  }
}
