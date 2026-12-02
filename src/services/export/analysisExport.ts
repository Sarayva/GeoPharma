import { PRESSURE_LABEL, type AnalysisConfig } from '../../constants/analysis'
import type { StoreAnalysis } from '../analysis/competition'
import type { BrickSummary } from '../analysis/brickSummary'
import { growth, type BranchRow } from '../sales/aggregate'
import { formatCnpj } from '../validation/normalize'
import { download, timestamp } from './download'

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/** Excel com as abas LOJAS e BRICKS, refletindo os filtros e a configuração da tela. */
export async function exportAnalysis(
  stores: StoreAnalysis[],
  bricks: BrickSummary[],
  config: AnalysisConfig,
  brickTitleOf: (r: StoreAnalysis) => string,
  brand: string,
  /** Vendas da loja no período escolhido; label descreve o período e a comparação. */
  sales?: { of: (storeId: string) => BranchRow | null; hasPrevious: boolean; label: string },
) {
  const XLSX = await import('xlsx')
  const [r1, r2, r3] = config.radii
  const lojas = stores.map((r) => ({
    Loja: r.store.name,
    Código: formatCnpj(r.store.externalCode),
    Município: r.store.city,
    Brick: brickTitleOf(r),
    'Concorrente mais próximo': r.nearestCompetitor?.establishment.name ?? '',
    'Bandeira do mais próximo': r.nearestCompetitor?.establishment.brand ?? '',
    'Distância (m)': r.nearestCompetitor ? Math.round(r.nearestCompetitor.meters) : '',
    [`Até ${r1} m`]: r.counts[0],
    [`Até ${r2} m`]: r.counts[1],
    [`Até ${r3} m`]: r.counts[2],
    Pontuação: r.score,
    Classificação: r.pressure ? PRESSURE_LABEL[r.pressure] : '',
    'Loja própria mais próxima': r.nearestOwn?.establishment.name ?? '',
    'Distância da própria (m)': r.nearestOwn ? Math.round(r.nearestOwn.meters) : '',
    'Distâncias imprecisas': r.imprecise.join('; '),
    ...(sales ? salesColumns(sales.of(r.store.id), sales.hasPrevious) : {}),
  }))
  const brands = [...new Set(bricks.flatMap((b) => Object.keys(b.competitorsByBrand)))].sort()
  const tabela = bricks.map((b) => ({
    Brick: b.code,
    Nome: b.label,
    'Lojas FSP': b.own,
    Concorrentes: b.competitors,
    ...Object.fromEntries(brands.map((name) => [name, b.competitorsByBrand[name] ?? 0])),
    'Participação FSP (%)': b.share === null ? '' : Math.round(b.share * 10) / 10,
    'Pontuação média FSP': b.meanScore === null ? '' : Math.round(b.meanScore * 10) / 10,
  }))
  const parametros = [
    { Parâmetro: 'Raios (m)', Valor: config.radii.join(' / ') },
    { Parâmetro: 'Pesos', Valor: config.weights.join(' / ') },
    { Parâmetro: 'Classificação', Valor: config.method === 'tercis' ? 'Tercis entre as lojas analisadas' : `Limites fixos: Alta ≥ ${config.fixedLimits.high}, Média ≥ ${config.fixedLimits.medium}` },
    { Parâmetro: 'Bandeira dos concorrentes', Valor: brand || 'Todas' },
    ...(sales ? [{ Parâmetro: 'Período de vendas', Valor: sales.label }] : []),
    { Parâmetro: 'Gerado em', Valor: new Date().toLocaleString('pt-BR') },
  ]
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(lojas), 'LOJAS')
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(tabela), 'BRICKS')
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(parametros), 'PARAMETROS')
  download(XLSX.write(book, { type: 'array', bookType: 'xlsx' }), `geopharma_concorrencia_${timestamp()}.xlsx`, XLSX_TYPE)
}

function salesColumns(row: BranchRow | null, hasPrevious: boolean) {
  const c = row?.current
  const g = row && (row.status === 'ok' || row.status === 'partial') ? growth(c?.revenue ?? 0, row.previous?.revenue) : null
  return {
    'Venda líquida (R$)': c ? Math.round(c.revenue * 100) / 100 : '',
    ...(hasPrevious ? { 'Variação venda (%)': g === null ? '' : Math.round(g * 1000) / 10 } : {}),
  }
}
