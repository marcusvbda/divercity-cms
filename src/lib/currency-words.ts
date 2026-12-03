const UNITS = [
  'zero',
  'um',
  'dois',
  'três',
  'quatro',
  'cinco',
  'seis',
  'sete',
  'oito',
  'nove',
  'dez',
  'onze',
  'doze',
  'treze',
  'catorze',
  'quinze',
  'dezesseis',
  'dezessete',
  'dezoito',
  'dezenove',
]
const TENS = [
  '',
  '',
  'vinte',
  'trinta',
  'quarenta',
  'cinquenta',
  'sessenta',
  'setenta',
  'oitenta',
  'noventa',
]
const HUNDREDS = [
  '',
  'cento',
  'duzentos',
  'trezentos',
  'quatrocentos',
  'quinhentos',
  'seiscentos',
  'setecentos',
  'oitocentos',
  'novecentos',
]

const MAX_REAIS = 999_999_999_999

function belowThousand(n: number): string {
  if (n === 100) return 'cem'
  const hundreds = Math.floor(n / 100)
  const rest = n % 100
  const parts: string[] = []
  if (hundreds) parts.push(HUNDREDS[hundreds])
  if (rest) {
    if (rest < 20) {
      parts.push(UNITS[rest])
    } else {
      const unit = rest % 10
      parts.push(
        unit
          ? `${TENS[Math.floor(rest / 10)]} e ${UNITS[unit]}`
          : TENS[rest / 10]
      )
    }
  }
  return parts.join(' e ')
}

function integerToWords(n: number): string {
  if (n === 0) return 'zero'
  const billions = Math.floor(n / 1e9)
  const millions = Math.floor((n % 1e9) / 1e6)
  const thousands = Math.floor((n % 1e6) / 1e3)
  const rest = n % 1e3

  const groups: { text: string; amount: number }[] = []
  if (billions) {
    groups.push({
      text: billions === 1 ? 'um bilhão' : `${belowThousand(billions)} bilhões`,
      amount: billions,
    })
  }
  if (millions) {
    groups.push({
      text: millions === 1 ? 'um milhão' : `${belowThousand(millions)} milhões`,
      amount: millions,
    })
  }
  if (thousands) {
    groups.push({
      text: thousands === 1 ? 'mil' : `${belowThousand(thousands)} mil`,
      amount: thousands,
    })
  }
  if (rest) groups.push({ text: belowThousand(rest), amount: rest })

  return groups.reduce((acc, group, index) => {
    if (index === 0) return acc + group.text
    const isLast = index === groups.length - 1
    const joinWithE = isLast && (group.amount < 100 || group.amount % 100 === 0)
    return `${acc}${joinWithE ? ' e ' : ' '}${group.text}`
  }, '')
}

export function currencyToWordsPtBR(value: number): string {
  if (!Number.isFinite(value) || value < 0) return ''
  const cents = Math.round(value * 100)
  const reais = Math.floor(cents / 100)
  const centavos = cents % 100
  if (reais > MAX_REAIS) return ''

  const reaisText =
    reais === 0
      ? ''
      : `${integerToWords(reais)} ${reais === 1 ? 'real' : reais >= 1e6 && reais % 1e6 === 0 ? 'de reais' : 'reais'}`
  const centavosText =
    centavos === 0
      ? ''
      : `${integerToWords(centavos)} ${centavos === 1 ? 'centavo' : 'centavos'}`

  if (reaisText && centavosText) return `${reaisText} e ${centavosText}`
  return reaisText || centavosText || 'zero reais'
}
