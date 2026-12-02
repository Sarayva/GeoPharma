/**
 * Somas e comparações de vendas por período. Funções puras: nada é gravado; ticket e
 * margem % são sempre recalculados a partir das somas (nunca média de percentuais).
 */
import type { Month, SalesPeriod, SalesRecord } from '../../types/sales'
import { comparisonRange, inRange, monthsBetween, rangeLength, resolvePeriod, type Range, type ResolvedPeriod } from './periods'

export interface Totals {
  revenue: number
  customers: number
  margin: number
  /** Meses com dado. */
  months: number
}

export const EMPTY_TOTALS: Totals = { revenue: 0, customers: 0, margin: 0, months: 0 }

export const marginPct = (t: Totals) => (t.revenue ? t.margin / t.revenue : null)
export const ticket = (t: Totals) => (t.customers ? t.revenue / t.customers : null)
/** Variação relativa (0,085 = +8,5%); null sem base de comparação. */
export const growth = (current: number, previous: number | null | undefined) =>
  previous ? current / previous - 1 : null

export function addTotals(a: Totals, b: Totals): Totals {
  return { revenue: a.revenue + b.revenue, customers: a.customers + b.customers, margin: a.margin + b.margin, months: Math.max(a.months, b.months) }
}

export const sumTotals = (list: Iterable<Totals>) => [...list].reduce(addTotals, EMPTY_TOTALS)

/** Soma por filial dentro do intervalo. */
export function totalsByBranch(records: SalesRecord[], range: Range, include: (branch: string) => boolean): Map<string, Totals> {
  const map = new Map<string, Totals>()
  for (const r of records) {
    if (!inRange(r.month, range) || !include(r.branch)) continue
    const t = map.get(r.branch) ?? { ...EMPTY_TOTALS }
    t.revenue += r.revenue
    t.customers += r.customers
    t.margin += r.margin
    t.months++
    map.set(r.branch, t)
  }
  return map
}

/**
 * ok: dados completos nos dois períodos · new: sem venda no período de comparação (loja nova)
 * · closed: sem venda no período atual · partial: faltam meses em um dos períodos.
 */
export type BranchStatus = 'ok' | 'new' | 'closed' | 'partial'

export const STATUS_LABEL: Record<BranchStatus, string> = {
  ok: '', new: 'Loja nova', closed: 'Sem venda no período', partial: 'Meses incompletos',
}

export interface BranchRow {
  branch: string
  current: Totals | null
  previous: Totals | null
  status: BranchStatus
}

export interface SalesView {
  range: ResolvedPeriod
  /** null quando não há comparação ou não há nenhum dado no período de comparação. */
  previous: Range | null
  /** Período de comparação pedido, mesmo sem dados (para avisar). */
  requested: Range | null
  rows: BranchRow[]
  byBranch: Map<string, BranchRow>
}

/** Monta a visão do período: uma linha por filial com o período atual e o de comparação. */
export function buildView(records: SalesRecord[], period: SalesPeriod, lastClosed: Month | null, include: (branch: string) => boolean): SalesView | null {
  const range = lastClosed ? resolvePeriod(period.spec, lastClosed) : null
  if (!range) return null
  const requested = comparisonRange(range, period.compare)
  const current = totalsByBranch(records, range, include)
  const before = requested ? totalsByBranch(records, requested, include) : new Map<string, Totals>()
  const previous = requested && before.size ? requested : null
  const size = rangeLength(range)
  const rows: BranchRow[] = []
  for (const branch of new Set([...current.keys(), ...before.keys()])) {
    const c = current.get(branch) ?? null
    const p = previous ? (before.get(branch) ?? null) : null
    let status: BranchStatus = 'ok'
    if (!c) status = 'closed'
    else if (previous && !p) status = 'new'
    else if (c.months < size || (p && p.months < size)) status = 'partial'
    rows.push({ branch, current: c, previous: p, status })
  }
  return { range, previous, requested, rows, byBranch: new Map(rows.map((r) => [r.branch, r])) }
}

export interface ViewSummary {
  current: Totals
  previous: Totals | null
  /** Mesmas lojas: só filiais com todos os meses nos dois períodos. */
  sameStore: { current: Totals; previous: Totals; count: number } | null
}

export function summarize(rows: BranchRow[], hasPrevious: boolean): ViewSummary {
  const current = sumTotals(rows.flatMap((r) => (r.current ? [r.current] : [])))
  if (!hasPrevious) return { current, previous: null, sameStore: null }
  const previous = sumTotals(rows.flatMap((r) => (r.previous ? [r.previous] : [])))
  const same = rows.filter((r) => r.status === 'ok')
  return {
    current,
    previous,
    sameStore: same.length
      ? { current: sumTotals(same.map((r) => r.current!)), previous: sumTotals(same.map((r) => r.previous!)), count: same.length }
      : null,
  }
}

export interface MonthPoint {
  month: Month
  revenue: number
  /** Mês correspondente no período de comparação. */
  previousMonth: Month | null
  previousRevenue: number | null
}

/** Venda mês a mês do período, alinhada com o mês correspondente da comparação. */
export function monthlySeries(records: SalesRecord[], view: SalesView, include: (branch: string) => boolean): MonthPoint[] {
  const byMonth = new Map<Month, number>()
  for (const r of records) if (include(r.branch)) byMonth.set(r.month, (byMonth.get(r.month) ?? 0) + r.revenue)
  const before = view.previous ? monthsBetween(view.previous.from, view.previous.to) : []
  return monthsBetween(view.range.from, view.range.to).map((month, i) => ({
    month,
    revenue: byMonth.get(month) ?? 0,
    previousMonth: before[i] ?? null,
    previousRevenue: before[i] !== undefined ? (byMonth.get(before[i]) ?? 0) : null,
  }))
}
