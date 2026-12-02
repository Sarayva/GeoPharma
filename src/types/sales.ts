/** Mês no formato AAAA-MM (ex.: "2026-07"). */
export type Month = string

/** Uma linha da planilha de vendas: uma filial em um mês. Chave: [branch+month]. */
export interface SalesRecord {
  /** Código da filial sem zeros à esquerda ("6" para "006"). */
  branch: string
  /** Nome como veio na planilha ("006 - 24HORAS"). */
  branchName: string
  month: Month
  /** Venda líquida, em R$. */
  revenue: number
  /** Quantidade de clientes (atendimentos) no mês. */
  customers: number
  /** Margem bruta, em R$. */
  margin: number
  importedAt: string
}

/** Decisão manual sobre uma filial: id da loja própria ou IGNORE (não é loja, ex.: depósito). */
export type SalesLinks = Record<string, string>
export const IGNORE_BRANCH = 'IGNORE'

export type PeriodKind = 'ytd' | 'year' | 'quarter' | 'month' | 'custom'

export interface PeriodSpec {
  kind: PeriodKind
  year?: number
  quarter?: 1 | 2 | 3 | 4
  month?: Month
  from?: Month
  to?: Month
}

/** yoy: mesmo período do ano anterior · prev: período imediatamente anterior · none: sem comparação. */
export type CompareMode = 'yoy' | 'prev' | 'none'

export interface SalesPeriod {
  spec: PeriodSpec
  compare: CompareMode
}

export const DEFAULT_SALES_PERIOD: SalesPeriod = { spec: { kind: 'ytd' }, compare: 'yoy' }
