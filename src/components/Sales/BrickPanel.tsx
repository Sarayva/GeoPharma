import { useMemo } from 'react'
import type { SalesData } from '../../hooks/useSales'
import { growth, STATUS_LABEL, summarize, type SalesView } from '../../services/sales/aggregate'
import { brickTitle, type Brick } from '../../services/bricks/bricks'
import type { Establishment } from '../../types/establishment'
import type { SalesPeriod } from '../../types/sales'
import { compareText, formatMoneyShort, formatNumber, plural } from '../../utils/text'
import { PeriodNote, PeriodPicker } from './PeriodPicker'
import { Change, SalesKpis } from './SalesKpis'

interface Props {
  brick: Brick | undefined
  code: string
  /** Estabelecimentos do brick no resultado filtrado do mapa (para as contagens). */
  inside: Establishment[]
  /** Lojas próprias do brick, ativas ou não (para as vendas, que não dependem dos filtros). */
  ownStores: Establishment[]
  filtered: boolean
  sales: SalesData
  view: SalesView | null
  period: SalesPeriod
  onPeriod: (p: SalesPeriod) => void
  onSelectStore: (id: string) => void
}

/** Painel lateral ao clicar em um brick: contagens e vendas FSP do período, comparadas. */
export function BrickPanel({ brick, code, inside, ownStores, filtered, sales, view, period, onPeriod, onSelectStore }: Props) {
  const own = inside.filter((e) => e.type === 'OWN').length
  const brands = new Map<string, number>()
  for (const e of inside) if (e.type === 'COMPETITOR') brands.set(e.brand.trim() || 'Sem bandeira', (brands.get(e.brand.trim() || 'Sem bandeira') ?? 0) + 1)
  const topBrands = [...brands].sort((a, b) => b[1] - a[1] || compareText(a[0], b[0]))

  const storeIds = useMemo(() => new Set(ownStores.map((e) => e.id)), [ownStores])
  const rows = useMemo(
    () => view?.rows.filter((r) => storeIds.has(sales.storeOfBranch.get(r.branch) ?? '')) ?? [],
    [view, storeIds, sales.storeOfBranch],
  )
  const summary = useMemo(() => (view && rows.length ? summarize(rows, !!view.previous) : null), [view, rows])
  const nameOf = new Map(ownStores.map((e) => [e.id, e.name]))
  const sorted = [...rows].sort((a, b) => (b.current?.revenue ?? 0) - (a.current?.revenue ?? 0))

  return (
    <div className="brick-panel">
      <h2>{brick ? brickTitle(brick) : code}</h2>
      {brick?.name && <p className="muted">{brick.name}</p>}
      <p>
        Lojas próprias: <strong>{formatNumber(own)}</strong> · Concorrentes: <strong>{formatNumber(inside.length - own)}</strong>
        {filtered && <span className="muted block">Contagem com os filtros atuais.</span>}
      </p>
      {topBrands.length > 0 && (
        <p className="muted">{topBrands.slice(0, 6).map(([b, n]) => `${b} ${n}`).join(' · ')}{topBrands.length > 6 && ' · …'}</p>
      )}

      <section className="nearby">
        <h3>Vendas FSP no brick</h3>
        {!sales.records.length ? (
          <p className="muted">Nenhuma venda importada. <a href="#/importacoes">Importar vendas</a></p>
        ) : !sales.lastClosed || !view ? (
          <p className="muted">Só há vendas do mês em aberto.</p>
        ) : (
          <>
            <PeriodPicker period={period} onChange={onPeriod} months={sales.months} lastClosed={sales.lastClosed} />
            <PeriodNote view={view} openMonths={[]} />
            {summary ? <SalesKpis summary={summary} compact /> : <p className="muted">Nenhuma loja do brick com venda no período.</p>}
            {sorted.length > 0 && (
              <ol className="nearby-list">
                {sorted.map((r) => {
                  const id = sales.storeOfBranch.get(r.branch)!
                  return (
                    <li key={r.branch}>
                      <button className="link" onClick={() => onSelectStore(id)}>{nameOf.get(id)}</button>
                      <span className="nowrap">
                        <b>{r.current ? formatMoneyShort(r.current.revenue) : '—'}</b>{' '}
                        {view.previous && (r.status === 'ok' || r.status === 'partial') && <Change value={growth(r.current?.revenue ?? 0, r.previous?.revenue)} />}
                        {r.status !== 'ok' && <small className="muted block">{STATUS_LABEL[r.status]}</small>}
                      </span>
                    </li>
                  )
                })}
              </ol>
            )}
            {ownStores.some((e) => !sales.branchOfStore.has(e.id)) && (
              <p className="muted">
                {plural(ownStores.filter((e) => !sales.branchOfStore.has(e.id)).length, 'loja do brick sem filial de vendas ligada', 'lojas do brick sem filial de vendas ligada')}. <a href="#/vendas">Ligar em Vendas</a>
              </p>
            )}
            <p className="muted">Só vendas da FSP: a participação de mercado depende de dados externos (IQVIA).</p>
          </>
        )}
      </section>
    </div>
  )
}
