import type { SalesData } from '../../hooks/useSales'
import { growth, marginPct, STATUS_LABEL, ticket, type SalesView } from '../../services/sales/aggregate'
import { describeRange } from '../../services/sales/periods'
import { formatMoney, formatMoneyCents, formatNumber, formatPercent } from '../../utils/text'
import { Change } from './SalesKpis'

/** Seção "Vendas" nos detalhes de uma loja própria, no período escolhido. */
export function StoreSales({ storeId, sales, view }: { storeId: string; sales: SalesData; view: SalesView | null }) {
  if (!sales.records.length || !view) return null
  const branch = sales.branchOfStore.get(storeId)
  const row = branch ? view.byBranch.get(branch) : undefined
  const c = row?.current
  const p = row?.previous
  return (
    <section className="nearby" aria-labelledby="store-sales-title">
      <h3 id="store-sales-title">Vendas · {describeRange(view.range)}</h3>
      {!branch ? (
        <p className="muted">Loja sem filial de vendas ligada. <a href="#/vendas">Ligar em Vendas</a></p>
      ) : !c ? (
        <p className="muted">Sem venda no período (filial {branch}).</p>
      ) : (
        <>
          <dl className="mini-stats">
            <div><dt>Venda líquida</dt><dd>{formatMoney(c.revenue)} {view.previous && row.status !== 'new' && <Change value={growth(c.revenue, p?.revenue)} />}</dd></div>
            <div><dt>Margem bruta</dt><dd>{marginPct(c) === null ? '—' : formatPercent(marginPct(c)!)} · {formatMoney(c.margin)}</dd></div>
            <div><dt>Clientes</dt><dd>{formatNumber(c.customers)} {view.previous && p && <Change value={growth(c.customers, p.customers)} />}</dd></div>
            <div><dt>Ticket médio</dt><dd>{ticket(c) === null ? '—' : formatMoneyCents(ticket(c)!)}</dd></div>
          </dl>
          {view.previous && <p className="muted">Comparado com {describeRange(view.previous)}{p ? `: ${formatMoney(p.revenue)}` : ''}.</p>}
          {row.status !== 'ok' && <p className="notice warning">{STATUS_LABEL[row.status]}: a variação pode não ser comparável.</p>}
        </>
      )}
    </section>
  )
}
