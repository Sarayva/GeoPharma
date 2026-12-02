import { describeRange, formatMonth, monthKey, quarterOf, yearOf } from '../../services/sales/periods'
import type { SalesView } from '../../services/sales/aggregate'
import type { CompareMode, Month, PeriodKind, PeriodSpec, SalesPeriod } from '../../types/sales'

interface Props {
  period: SalesPeriod
  onChange: (p: SalesPeriod) => void
  /** Meses fechados com dados, em ordem. */
  months: Month[]
  lastClosed: Month
}

const KIND_LABEL: Record<PeriodKind, string> = {
  ytd: 'Acumulado do ano', year: 'Ano', quarter: 'Trimestre', month: 'Mês', custom: 'Personalizado',
}

const COMPARE_LABEL: Record<CompareMode, string> = {
  yoy: 'Mesmo período do ano anterior', prev: 'Período imediatamente anterior', none: 'Sem comparação',
}

/** Período inicial de cada tipo, a partir do último mês fechado. */
function defaults(kind: PeriodKind, last: Month): PeriodSpec {
  const year = yearOf(last)
  if (kind === 'year') return { kind, year }
  if (kind === 'quarter') return { kind, year, quarter: quarterOf(last) }
  if (kind === 'month') return { kind, month: last }
  if (kind === 'custom') return { kind, from: monthKey(year, 1), to: last }
  return { kind }
}

/** Escolha do período (ano, trimestre, mês, acumulado ou personalizado) e da comparação. */
export function PeriodPicker({ period, onChange, months, lastClosed }: Props) {
  const { spec, compare } = period
  const set = (s: PeriodSpec) => onChange({ ...period, spec: s })
  const years = [...new Set(months.map(yearOf))].sort((a, b) => b - a)
  const year = spec.year ?? yearOf(lastClosed)
  const quarters = [...new Set(months.filter((m) => yearOf(m) === year).map(quarterOf))]
  const desc = [...months].reverse()
  const monthSelect = (label: string, value: Month | undefined, onPick: (m: Month) => void) => (
    <label className="field">
      <span>{label}</span>
      <select value={value ?? lastClosed} onChange={(e) => onPick(e.target.value)}>
        {desc.map((m) => <option key={m} value={m}>{formatMonth(m)}</option>)}
      </select>
    </label>
  )

  return (
    <div className="filter-bar period-picker">
      <label className="field">
        <span>Período</span>
        <select value={spec.kind} onChange={(e) => set(defaults(e.target.value as PeriodKind, lastClosed))}>
          {(Object.keys(KIND_LABEL) as PeriodKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
        </select>
      </label>
      {(spec.kind === 'year' || spec.kind === 'quarter') && (
        <label className="field">
          <span>Ano</span>
          <select value={year} onChange={(e) => set({ ...spec, year: Number(e.target.value) })}>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
      )}
      {spec.kind === 'quarter' && (
        <label className="field">
          <span>Trimestre</span>
          <select value={spec.quarter ?? quarters.at(-1) ?? 1} onChange={(e) => set({ ...spec, quarter: Number(e.target.value) as 1 | 2 | 3 | 4 })}>
            {([1, 2, 3, 4] as const).map((q) => <option key={q} value={q} disabled={!quarters.includes(q)}>{q}º trimestre</option>)}
          </select>
        </label>
      )}
      {spec.kind === 'month' && monthSelect('Mês', spec.month, (m) => set({ ...spec, month: m }))}
      {spec.kind === 'custom' && (
        <>
          {monthSelect('De', spec.from, (m) => set({ ...spec, from: m }))}
          {monthSelect('Até', spec.to, (m) => set({ ...spec, to: m }))}
        </>
      )}
      <label className="field">
        <span>Comparar com</span>
        <select value={compare} onChange={(e) => onChange({ ...period, compare: e.target.value as CompareMode })}>
          {(Object.keys(COMPARE_LABEL) as CompareMode[]).map((c) => <option key={c} value={c}>{COMPARE_LABEL[c]}</option>)}
        </select>
      </label>
    </div>
  )
}

/** Frase do período: "Jan–Nov/2026 comparado com Jan–Nov/2025", com os avisos. */
export function PeriodNote({ view, openMonths }: { view: SalesView; openMonths: Month[] }) {
  const { range, previous, requested } = view
  return (
    <p className="muted period-note" role="status">
      <strong>{describeRange(range)}</strong>
      {previous && <> comparado com <strong>{describeRange(previous)}</strong></>}
      {range.truncated && ` · vai até ${formatMonth(range.to)}`}
      {openMonths.length > 0 && ` · ${openMonths.map(formatMonth).join(', ')} em aberto, fora das análises`}
      {requested && !previous && ` · sem dados de ${describeRange(requested)} para comparar`}
    </p>
  )
}
