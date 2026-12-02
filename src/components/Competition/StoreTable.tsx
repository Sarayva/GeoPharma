import { Fragment, useState } from 'react'
import type { AnalysisConfig } from '../../constants/analysis'
import type { StoreAnalysis } from '../../services/analysis/competition'
import { growth, STATUS_LABEL, type BranchRow } from '../../services/sales/aggregate'
import { displayAddress } from '../../utils/establishment'
import { compareText, formatMoneyShort } from '../../utils/text'
import { Change } from '../Sales/SalesKpis'
import { formatMeters, ImpreciseMark, PressureBadge } from './PressureBadge'

interface Props {
  rows: StoreAnalysis[]
  config: AnalysisConfig
  brickText: (r: StoreAnalysis) => string
  /** Vendas da loja no período escolhido; ausente quando não há vendas importadas. */
  sales?: { of: (storeId: string) => BranchRow | null; hasPrevious: boolean }
}

type SortKey = 'name' | 'city' | 'brick' | 'nearest' | 'distance' | 'r1' | 'r2' | 'r3' | 'score' | 'pressure' | 'own' | 'sales' | 'salesChange'

/** Variação de venda só quando as duas pontas existem (não para loja nova ou sem venda). */
const salesGrowth = (s: BranchRow | null | undefined) =>
  s && (s.status === 'ok' || s.status === 'partial') ? growth(s.current?.revenue ?? 0, s.previous?.revenue) : null
const PRESSURE_ORDER = { HIGH: 3, MEDIUM: 2, LOW: 1 }
/** Distâncias começam do menor; contagens e pontos, do maior. */
const ASCENDING_FIRST = new Set<SortKey>(['distance', 'own'])

export function StoreTable({ rows, config, brickText, sales }: Props) {
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'score', desc: true })
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [r1, r2, r3] = config.radii

  const value = (r: StoreAnalysis, k: SortKey): string | number => {
    switch (k) {
      case 'name': return r.store.name
      case 'city': return r.store.city
      case 'brick': return brickText(r)
      case 'nearest': return r.nearestCompetitor?.establishment.name ?? ''
      case 'distance': return r.nearestCompetitor?.meters ?? Infinity
      case 'r1': return r.counts[0]
      case 'r2': return r.counts[1]
      case 'r3': return r.counts[2]
      case 'score': return r.score
      case 'pressure': return r.pressure ? PRESSURE_ORDER[r.pressure] : 0
      case 'own': return r.nearestOwn?.meters ?? Infinity
      case 'sales': return sales?.of(r.store.id)?.current?.revenue ?? -1
      case 'salesChange': return salesGrowth(sales?.of(r.store.id)) ?? -Infinity
    }
  }
  const sorted = [...rows].sort((a, b) => {
    const [x, y] = [value(a, sort.key), value(b, sort.key)]
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : compareText(String(x), String(y))
    return (sort.desc ? -c : c) || compareText(a.store.name, b.store.name)
  })
  const header = (k: SortKey, label: string, numeric = false) => (
    <th aria-sort={sort.key === k ? (sort.desc ? 'descending' : 'ascending') : undefined} className={numeric ? 'num' : undefined}>
      <button className="sort" onClick={() => setSort({ key: k, desc: sort.key === k ? !sort.desc : numeric && !ASCENDING_FIRST.has(k) })}>
        {label}{sort.key === k ? (sort.desc ? ' ▼' : ' ▲') : ''}
      </button>
    </th>
  )
  const toggle = (id: string) => {
    const next = new Set(open)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setOpen(next)
  }

  if (!rows.length) return <p className="empty">Nenhuma loja própria ativa com coordenadas corresponde aos filtros.</p>
  return (
    <div className="table-wrap">
      <table className="competition">
        <thead>
          <tr>
            <th aria-label="Expandir" />
            {header('name', 'Loja')}
            {header('city', 'Município')}
            {header('brick', 'Brick')}
            {header('nearest', 'Concorrente mais próximo')}
            {header('distance', 'Distância', true)}
            {header('r1', `≤ ${r1} m`, true)}
            {header('r2', `≤ ${r2} m`, true)}
            {header('r3', `≤ ${r3} m`, true)}
            {header('score', 'Pontos', true)}
            {header('pressure', 'Pressão', true)}
            {header('own', 'Própria mais próxima', true)}
            {sales && header('sales', 'Venda', true)}
            {sales?.hasPrevious && header('salesChange', 'Var. venda', true)}
            <th>Mapa</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => {
            const expanded = open.has(r.store.id)
            return (
              <Fragment key={r.store.id}>
                <tr>
                  <td>
                    <button className="icon-button expand" aria-expanded={expanded} disabled={!r.nearby.length}
                      aria-label={`Concorrentes até ${r3} m de ${r.store.name}`} onClick={() => toggle(r.store.id)}>
                      {expanded ? '▾' : '▸'}
                    </button>
                  </td>
                  <td><strong>{r.store.name}</strong> <ImpreciseMark reasons={r.imprecise} /></td>
                  <td>{r.store.city}</td>
                  <td>{brickText(r)}</td>
                  <td>{r.nearestCompetitor ? <>{r.nearestCompetitor.establishment.name}<small className="muted block">{r.nearestCompetitor.establishment.brand}</small></> : '—'}</td>
                  <td className="num">{r.nearestCompetitor ? formatMeters(r.nearestCompetitor.meters) : '—'}</td>
                  <td className="num">{r.counts[0]}</td>
                  <td className="num">{r.counts[1]}</td>
                  <td className="num">{r.counts[2]}</td>
                  <td className="num"><strong>{r.score}</strong></td>
                  <td className="num"><PressureBadge pressure={r.pressure} /></td>
                  <td className="num">{r.nearestOwn ? <>{r.nearestOwn.establishment.name}<small className="muted block">{formatMeters(r.nearestOwn.meters)}</small></> : '—'}</td>
                  {sales && <SalesCells row={sales.of(r.store.id)} hasPrevious={sales.hasPrevious} />}
                  <td><a className="link" href={`#/mapa?id=${encodeURIComponent(r.store.id)}&raios`}>Ver no mapa</a></td>
                </tr>
                {expanded && (
                  <tr className="expanded">
                    <td />
                    <td colSpan={12 + (sales ? 1 : 0) + (sales?.hasPrevious ? 1 : 0)}>
                      <table className="nested">
                        <thead><tr><th>Concorrente</th><th>Bandeira</th><th>Endereço</th><th className="num">Distância</th></tr></thead>
                        <tbody>
                          {r.nearby.map((n) => (
                            <tr key={n.establishment.id}>
                              <td>{n.establishment.name}</td>
                              <td>{n.establishment.brand || '—'}</td>
                              <td>{displayAddress(n.establishment)}</td>
                              <td className="num">{formatMeters(n.meters)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function SalesCells({ row, hasPrevious }: { row: BranchRow | null; hasPrevious: boolean }) {
  const c = row?.current
  const why = row ? STATUS_LABEL[row.status] : 'Sem filial de vendas ligada'
  return (
    <>
      <td className="num">{c ? formatMoneyShort(c.revenue) : <span className="muted" title={why}>—</span>}</td>
      {hasPrevious && (
        <td className="num">
          {salesGrowth(row) !== null ? <Change value={salesGrowth(row)} /> : <span className="muted" title={why}>{row && row.status !== 'ok' ? STATUS_LABEL[row.status] : '—'}</span>}
        </td>
      )}
    </>
  )
}
