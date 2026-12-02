/**
 * Meses e períodos de análise. Tudo em AAAA-MM; o mês corrente nunca entra nas análises
 * (os períodos são cortados no último mês fechado).
 */
import type { CompareMode, Month, PeriodSpec } from '../../types/sales'

const pad = (n: number) => String(n).padStart(2, '0')
export const monthKey = (year: number, month: number): Month => `${year}-${pad(month)}`
export const yearOf = (m: Month) => Number(m.slice(0, 4))
export const monthNumber = (m: Month) => Number(m.slice(5, 7))
const indexOf = (m: Month) => yearOf(m) * 12 + monthNumber(m) - 1
const fromIndex = (i: number): Month => monthKey(Math.floor(i / 12), (i % 12) + 1)

export const addMonths = (m: Month, n: number): Month => fromIndex(indexOf(m) + n)
export const quarterOf = (m: Month) => Math.ceil(monthNumber(m) / 3) as 1 | 2 | 3 | 4

export function monthsBetween(from: Month, to: Month): Month[] {
  const out: Month[] = []
  for (let i = indexOf(from); i <= indexOf(to); i++) out.push(fromIndex(i))
  return out
}

export const currentMonth = (d = new Date()): Month => monthKey(d.getFullYear(), d.getMonth() + 1)

export const MONTH_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const MONTH_FULL = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** "Jul/2026" */
export const formatMonth = (m: Month) => `${MONTH_SHORT[monthNumber(m) - 1]}/${yearOf(m)}`

/** Número do mês (1-12) a partir de "Jul", "julho", "07"… ou null. Texto já normalizado. */
export function parseMonthName(text: string): number | null {
  const t = text.trim()
  if (/^\d{1,2}$/.test(t)) {
    const n = Number(t)
    return n >= 1 && n <= 12 ? n : null
  }
  if (t.length < 3) return null
  const i = MONTH_FULL.findIndex((name) => name.startsWith(t) || t.startsWith(name))
  return i >= 0 ? i + 1 : null
}

export interface Range {
  from: Month
  to: Month
}

export const rangeLength = (r: Range) => indexOf(r.to) - indexOf(r.from) + 1
export const inRange = (m: Month, r: Range) => m >= r.from && m <= r.to

/** "2026", "3º tri/2026", "Jan–Nov/2026", "Jul/2026" ou "Out/2025 a Mar/2026". */
export function describeRange({ from, to }: Range): string {
  if (from === to) return formatMonth(from)
  const y = yearOf(from)
  if (y === yearOf(to)) {
    const [a, b] = [monthNumber(from), monthNumber(to)]
    if (a === 1 && b === 12) return String(y)
    if (a % 3 === 1 && b === a + 2) return `${Math.ceil(a / 3)}º tri/${y}`
    return `${MONTH_SHORT[a - 1]}–${MONTH_SHORT[b - 1]}/${y}`
  }
  return `${formatMonth(from)} a ${formatMonth(to)}`
}

export interface ResolvedPeriod extends Range {
  /** O período foi cortado no último mês fechado (ex.: 2026 só até novembro). */
  truncated: boolean
}

/** Intervalo de meses do período escolhido, cortado no último mês fechado. null se não há meses. */
export function resolvePeriod(spec: PeriodSpec, lastClosed: Month): ResolvedPeriod | null {
  let from: Month
  let to: Month
  const year = spec.year ?? yearOf(lastClosed)
  switch (spec.kind) {
    case 'ytd':
      ;[from, to] = [monthKey(yearOf(lastClosed), 1), lastClosed]
      break
    case 'year':
      ;[from, to] = [monthKey(year, 1), monthKey(year, 12)]
      break
    case 'quarter': {
      const q = spec.quarter ?? quarterOf(lastClosed)
      ;[from, to] = [monthKey(year, q * 3 - 2), monthKey(year, q * 3)]
      break
    }
    case 'month':
      from = to = spec.month ?? lastClosed
      break
    case 'custom':
      ;[from, to] = [spec.from ?? lastClosed, spec.to ?? lastClosed]
      if (from > to) [from, to] = [to, from]
      break
  }
  if (from > lastClosed) return null
  const truncated = to > lastClosed
  return { from, to: truncated ? lastClosed : to, truncated }
}

/** Período de comparação: mesmo período do ano anterior ou o imediatamente anterior. */
export function comparisonRange(range: Range, mode: CompareMode): Range | null {
  if (mode === 'none') return null
  const shift = mode === 'yoy' ? -12 : -rangeLength(range)
  return { from: addMonths(range.from, shift), to: addMonths(range.to, shift) }
}
