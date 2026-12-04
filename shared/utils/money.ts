/**
 * Money helpers. All amounts are integers in kobo (1 naira = 100 kobo).
 * Never use floats for money anywhere in the codebase; this module is the one place that
 * converts between kobo and display strings.
 */

export const KOBO_PER_NAIRA = 100
/** Nigerian VAT, in basis points (7.5 %). Prices are VAT-inclusive. */
export const VAT_RATE_BP = 750

export function nairaToKobo(naira: number): number {
  return Math.round(naira * KOBO_PER_NAIRA)
}

const wholeFormatter = new Intl.NumberFormat('en-NG', { maximumFractionDigits: 0 })
const fractionFormatter = new Intl.NumberFormat('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** ₦1,250,000 (or ₦1,250,000.50 when there are kobo). */
export function formatNaira(kobo: number): string {
  const sign = kobo < 0 ? '−' : ''
  const abs = Math.abs(kobo)
  const formatter = abs % KOBO_PER_NAIRA === 0 ? wholeFormatter : fractionFormatter
  return `${sign}₦${formatter.format(abs / KOBO_PER_NAIRA)}`
}

/** The VAT portion already contained in a VAT-inclusive amount. */
export function vatPortion(inclusiveKobo: number, rateBp = VAT_RATE_BP): number {
  return Math.round((inclusiveKobo * rateBp) / (10_000 + rateBp))
}

export function isValidKobo(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}
