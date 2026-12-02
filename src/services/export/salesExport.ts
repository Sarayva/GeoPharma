import type { Establishment } from '../../types/establishment'
import type { SalesData } from '../../hooks/useSales'
import { growth, marginPct, monthlySeries, STATUS_LABEL, ticket, type SalesView } from '../sales/aggregate'
import { LINK_SOURCE_LABEL, stripBranchCode } from '../sales/matching'
import { describeRange, formatMonth } from '../sales/periods'
import { download, timestamp } from './download'

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const round = (n: number | null, digits = 2) => (n === null ? '' : Math.round(n * 10 ** digits) / 10 ** digits)
const pct = (n: number | null) => (n === null ? '' : Math.round(n * 1000) / 10)

/** Excel com as abas LOJAS, MESES e PARAMETROS do período escolhido na tela Vendas. */
export async function exportSales(view: SalesView, sales: SalesData, stores: Map<string, Establishment>) {
  const XLSX = await import('xlsx')
  const hasPrevious = !!view.previous
  const lojas = view.rows.map((r) => {
    const m = sales.matches.get(r.branch)
    const c = r.current
    const p = r.previous
    return {
      Filial: r.branch,
      'Nome na planilha': stripBranchCode(m?.name ?? ''),
      'Loja no cadastro': m?.storeId ? (stores.get(m.storeId)?.name ?? '') : '',
      'Ligação': m ? LINK_SOURCE_LABEL[m.source] : '',
      'Venda líquida (R$)': round(c?.revenue ?? 0),
      'Margem bruta (R$)': round(c?.margin ?? 0),
      'Margem (%)': pct(c ? marginPct(c) : null),
      Clientes: c?.customers ?? 0,
      'Ticket médio (R$)': round(c ? ticket(c) : null),
      ...(hasPrevious ? {
        'Venda comparação (R$)': round(p?.revenue ?? null),
        'Variação venda (%)': pct(growth(c?.revenue ?? 0, p?.revenue)),
        'Clientes comparação': p?.customers ?? '',
      } : {}),
      Situação: STATUS_LABEL[r.status],
    }
  })
  const meses = monthlySeries(sales.records, view, sales.include).map((p) => ({
    Mês: formatMonth(p.month),
    'Venda líquida (R$)': round(p.revenue),
    ...(hasPrevious ? {
      'Mês comparado': p.previousMonth ? formatMonth(p.previousMonth) : '',
      'Venda comparação (R$)': round(p.previousRevenue),
      'Variação (%)': pct(growth(p.revenue, p.previousRevenue)),
    } : {}),
  }))
  const parametros = [
    { Parâmetro: 'Período', Valor: describeRange(view.range) },
    { Parâmetro: 'Comparado com', Valor: view.previous ? describeRange(view.previous) : 'Sem comparação' },
    { Parâmetro: 'Mês em aberto (fora)', Valor: sales.openMonths.map(formatMonth).join(', ') || '—' },
    { Parâmetro: 'Filiais fora dos totais', Valor: [...sales.matches.values()].filter((m) => m.ignored).map((m) => stripBranchCode(m.name)).join(', ') || '—' },
    { Parâmetro: 'Gerado em', Valor: new Date().toLocaleString('pt-BR') },
  ]
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(lojas), 'LOJAS')
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(meses), 'MESES')
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(parametros), 'PARAMETROS')
  download(XLSX.write(book, { type: 'array', bookType: 'xlsx' }), `geopharma_vendas_${timestamp()}.xlsx`, XLSX_TYPE)
}
