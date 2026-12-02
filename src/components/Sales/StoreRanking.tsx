import { useState } from 'react'
import { growth, marginPct, STATUS_LABEL, ticket, type BranchRow } from '../../services/sales/aggregate'
import { stripBranchCode, type BranchMatch } from '../../services/sales/matching'
import type { Establishment } from '../../types/establishment'
import { compareText, formatMoney, formatMoneyCents, formatNumber, formatPercent } from '../../utils/text'
import { Change } from './SalesKpis'

interface Props {
  rows: BranchRow[]
  matches: Map<string, BranchMatch>
  stores: Map<string, Establishment>
  hasPrevious: boolean
}

type SortKey = 'name' | 'revenue' | 'change' | 'share' | 'margin' | 'customers' | 'ticket'

/** Nome da loja no cadastro ou, sem ligação, o nome da filial na planilha. */
export function rowName(r: BranchRow, matches: Map<string, BranchMatch>, stores: Map<string, Establishment>): string {
  const m = matches.get(r.branch)
  const store = m?.storeId ? stores.get(m.storeId) : undefined
  return store?.name ?? stripBranchCode(m?.name ?? r.branch)
}

/** Ranking das lojas no período, com variação, participação e situação. */
export function StoreRanking({ rows, matches, stores, hasPrevious }: Props) {
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'revenue', desc: true })
  const total = rows.reduce((s, r) => s + (r.current?.revenue ?? 0), 0)
  const value = (r: BranchRow, k: SortKey): number | string => {
    const c = r.current
    switch (k) {
      case 'name': return rowName(r, matches, stores)
      case 'revenue': return c?.revenue ?? -1
      case 'change': return growth(c?.revenue ?? 0, r.previous?.revenue) ?? -Infinity
      case 'share': return c && total ? c.revenue / total : -1
      case 'margin': return (c && marginPct(c)) ?? -1
      case 'customers': return c?.customers ?? -1
      case 'ticket': return (c && ticket(c)) ?? -1
    }
  }
  const sorted = [...rows].sort((a, b) => {
    const [x, y] = [value(a, sort.key), value(b, sort.key)]
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : compareText(String(x), String(y))
    return (sort.desc ? -c : c) || compareText(rowName(a, matches, stores), rowName(b, matches, stores))
  })
  const header = (k: SortKey, label: string, numeric = true) => (
    <th aria-sort={sort.key === k ? (sort.desc ? 'descending' : 'ascending') : undefined} className={numeric ? 'num' : undefined}>
      <button className="sort" onClick={() => setSort({ key: k, desc: sort.key === k ? !sort.desc : numeric })}>
        {label}{sort.key === k ? (sort.desc ? ' ▼' : ' ▲') : ''}
      </button>
    </th>
  )

  if (!rows.length) return <p className="empty">Nenhuma venda no período.</p>
  return (
    <div className="table-wrap">
      <table className="competition">
        <thead>
          <tr>
            <th className="num">#</th>
            {header('name', 'Loja', false)}
            <th>Filial</th>
            {header('revenue', 'Venda líquida')}
            {hasPrevious && header('change', 'Variação')}
            {header('share', 'Part.')}
            {header('margin', 'Margem')}
            {header('customers', 'Clientes')}
            {header('ticket', 'Ticket')}
            <th>Situação</th>
            <th>Mapa</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r, i) => {
            const c = r.current
            const m = matches.get(r.branch)
            const mc = c ? marginPct(c) : null
            const tc = c ? ticket(c) : null
            return (
              <tr key={r.branch}>
                <td className="num muted">{i + 1}</td>
                <td><strong>{rowName(r, matches, stores)}</strong>{!m?.storeId && <small className="muted block">sem loja ligada</small>}</td>
                <td className="muted">{r.branch}</td>
                <td className="num">{c ? formatMoney(c.revenue) : '—'}</td>
                {hasPrevious && <td className="num">{r.status === 'ok' || r.status === 'partial' ? <Change value={growth(c?.revenue ?? 0, r.previous?.revenue)} /> : <span className="muted">—</span>}</td>}
                <td className="num">{c && total ? formatPercent(c.revenue / total) : '—'}</td>
                <td className="num">{mc === null ? '—' : formatPercent(mc)}</td>
                <td className="num">{c ? formatNumber(c.customers) : '—'}</td>
                <td className="num">{tc === null ? '—' : formatMoneyCents(tc)}</td>
                <td>{r.status !== 'ok' && <span className={`badge status-${r.status}`}>{STATUS_LABEL[r.status]}</span>}</td>
                <td>{m?.storeId && <a className="link" href={`#/mapa?id=${encodeURIComponent(m.storeId)}`}>Ver no mapa</a>}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
