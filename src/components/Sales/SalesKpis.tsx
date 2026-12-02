import { growth, marginPct, ticket, type ViewSummary } from '../../services/sales/aggregate'
import { formatChange, formatMoney, formatMoneyCents, formatMoneyShort, formatNumber, formatPercent } from '../../utils/text'

/** Variação com seta e sinal (a cor só reforça; o sinal já diz a direção). */
export function Change({ value, points = false }: { value: number | null; points?: boolean }) {
  if (value === null || !Number.isFinite(value)) return <span className="muted">—</span>
  const text = points
    ? `${value > 0 ? '+' : value < 0 ? '−' : ''}${(Math.abs(value) * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} p.p.`
    : formatChange(value)
  const dir = value > 0.0005 ? 'up' : value < -0.0005 ? 'down' : 'flat'
  return <span className={`change ${dir}`}>{dir === 'up' ? '▲ ' : dir === 'down' ? '▼ ' : ''}{text}</span>
}

interface Props {
  summary: ViewSummary
  /** Versão estreita para o painel lateral do mapa. */
  compact?: boolean
}

/** Indicadores do período: venda, margem, clientes e ticket, com a variação. */
export function SalesKpis({ summary, compact }: Props) {
  const { current: c, previous: p, sameStore } = summary
  const mc = marginPct(c)
  const mp = p ? marginPct(p) : null
  const tc = ticket(c)
  const tp = p ? ticket(p) : null
  const tiles = [
    { label: 'Venda líquida', value: formatMoneyShort(c.revenue), title: formatMoney(c.revenue), change: growth(c.revenue, p?.revenue), before: p ? formatMoneyShort(p.revenue) : '' },
    { label: 'Margem bruta', value: mc === null ? '—' : formatPercent(mc), title: formatMoney(c.margin), change: mc !== null && mp !== null ? mc - mp : null, points: true, before: mp !== null ? formatPercent(mp) : '' },
    { label: 'Clientes', value: formatNumber(c.customers), title: '', change: growth(c.customers, p?.customers), before: p ? formatNumber(p.customers) : '' },
    { label: 'Ticket médio', value: tc === null ? '—' : formatMoneyCents(tc), title: '', change: tc !== null && tp !== null ? tc / tp - 1 : null, before: tp !== null ? formatMoneyCents(tp) : '' },
  ]
  return (
    <>
      <div className={compact ? 'kpis compact' : 'kpis'}>
        {tiles.map((t) => (
          <div key={t.label} className="kpi">
            <span className="muted">{t.label}</span>
            <strong title={t.title || undefined}>{t.value}</strong>
            {p && <span><Change value={t.change} points={t.points} />{!compact && t.before && <span className="muted"> · antes {t.before}</span>}</span>}
          </div>
        ))}
      </div>
      {sameStore && (
        <p className="muted same-store">
          Mesmas lojas: <Change value={growth(sameStore.current.revenue, sameStore.previous.revenue)} /> em venda,
          considerando {formatNumber(sameStore.count)} {sameStore.count === 1 ? 'loja' : 'lojas'} com todos os meses nos dois períodos.
        </p>
      )}
    </>
  )
}
