import { useMemo, useState } from 'react'
import { BranchLinks } from '../../components/Sales/BranchLinks'
import { MonthlyChart } from '../../components/Sales/MonthlyChart'
import { PeriodNote, PeriodPicker } from '../../components/Sales/PeriodPicker'
import { SalesKpis } from '../../components/Sales/SalesKpis'
import { StoreRanking } from '../../components/Sales/StoreRanking'
import { useSales, useSalesView } from '../../hooks/useSales'
import { monthlySeries, summarize } from '../../services/sales/aggregate'
import { describeRange } from '../../services/sales/periods'
import { exportSales } from '../../services/export/salesExport'
import type { Establishment } from '../../types/establishment'
import type { SalesPeriod } from '../../types/sales'
import { errorMessage, plural } from '../../utils/text'

interface Props {
  items: Establishment[]
  period: SalesPeriod
  onPeriod: (p: SalesPeriod) => void
}

export default function SalesPage({ items, period, onPeriod }: Props) {
  const sales = useSales(items)
  const view = useSalesView(sales, period)
  const [error, setError] = useState('')
  const own = useMemo(() => items.filter((e) => e.type === 'OWN'), [items])
  const stores = useMemo(() => new Map(own.map((e) => [e.id, e])), [own])
  const summary = useMemo(() => (view ? summarize(view.rows, !!view.previous) : null), [view])
  const points = useMemo(() => (view ? monthlySeries(sales.records, view, sales.include) : []), [sales.records, view, sales.include])

  if (sales.loading) return <p className="page muted">Carregando vendas…</p>
  if (!sales.records.length)
    return (
      <div className="page">
        <h1>Vendas</h1>
        <section className="card">
          <h2>Nenhuma venda importada</h2>
          <p>Importe a planilha de vendas por filial e mês para ver totais, comparações e o ranking das lojas.</p>
          <a className="button primary" href="#/importacoes">Importar vendas</a>
        </section>
      </div>
    )

  return (
    <div className="page">
      <div className="page-head">
        <h1>Vendas</h1>
        <button disabled={!view} onClick={() => view && exportSales(view, sales, stores).catch((e) => setError(errorMessage(e)))}>Exportar (Excel)</button>
      </div>
      {error && <p className="notice error" role="alert">{error}</p>}
      {!sales.lastClosed || !view ? (
        <p className="notice warning">Só há vendas do mês corrente, que ainda está em aberto. Importe meses fechados para ver as análises.</p>
      ) : (
        <>
          <PeriodPicker period={period} onChange={onPeriod} months={sales.months} lastClosed={sales.lastClosed} />
          <PeriodNote view={view} openMonths={sales.openMonths} />
          {sales.unlinked.length > 0 && (
            <p className="notice warning">
              {plural(sales.unlinked.length, 'filial está', 'filiais estão')} sem loja ligada: entram nos totais, mas não no mapa nem nos bricks. Veja "Filiais × lojas" abaixo.
            </p>
          )}
          {summary && <SalesKpis summary={summary} />}
          <section className="card">
            <h2>Venda líquida mês a mês</h2>
            <MonthlyChart points={points} currentLabel={describeRange(view.range)} previousLabel={view.previous ? describeRange(view.previous) : null} />
          </section>
          <h2>Lojas</h2>
          <StoreRanking rows={view.rows} matches={sales.matches} stores={stores} hasPrevious={!!view.previous} />
        </>
      )}
      <BranchLinks matches={sales.matches} stores={own} />
    </div>
  )
}
