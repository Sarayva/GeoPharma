import { useMemo } from 'react'
import { useSales, useSalesView } from '../../hooks/useSales'
import { summarize } from '../../services/sales/aggregate'
import { describeRange } from '../../services/sales/periods'
import type { Establishment } from '../../types/establishment'
import type { SalesPeriod } from '../../types/sales'
import { SalesKpis } from './SalesKpis'

/** Dashboard: indicadores de vendas do período escolhido, com atalho para a tela Vendas. */
export function SalesCard({ items, period }: { items: Establishment[]; period: SalesPeriod }) {
  const sales = useSales(items)
  const view = useSalesView(sales, period)
  const summary = useMemo(() => (view ? summarize(view.rows, !!view.previous) : null), [view])
  if (!view || !summary) return null
  return (
    <section className="card sales-card" aria-labelledby="sales-title">
      <h2 id="sales-title">Vendas · {describeRange(view.range)}{view.previous && <span className="muted"> comparado com {describeRange(view.previous)}</span>}</h2>
      <SalesKpis summary={summary} />
      <a className="link" href="#/vendas">Ver mês a mês, ranking das lojas e mudar o período</a>
    </section>
  )
}
