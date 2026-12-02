/**
 * Leitura da planilha de vendas por filial e mês (exportação "venda_geral_pivot_filial").
 * Recebe a aba já convertida em texto (sheetToMatrix) e devolve registros prontos para gravar.
 */
import type { Month, SalesRecord } from '../../types/sales'
import { normalize } from '../../utils/text'
import type { SheetRow } from '../excel/workbookReader'
import { monthKey, parseMonthName } from './periods'

type Column = 'branch' | 'branchName' | 'period' | 'month' | 'year' | 'revenue' | 'customers' | 'margin'

/** Nomes de coluna já normalizados. "Margem Bruta %" vira "margem bruta" e por isso não é alias de R$. */
const ALIASES: Record<Column, string[]> = {
  branch: ['filial', 'cod filial', 'codigo filial', 'codigo da filial', 'cod loja', 'codigo loja'],
  branchName: ['nome filial', 'nome da filial', 'nome loja', 'descricao filial'],
  period: ['mes ano', 'periodo', 'competencia', 'mes referencia'],
  month: ['mes'],
  year: ['ano'],
  revenue: ['venda liquida', 'venda liquida r', 'vendas liquidas', 'faturamento liquido'],
  customers: ['qtde clientes', 'qtd clientes', 'quantidade clientes', 'quantidade de clientes', 'clientes'],
  margin: ['margem bruta r', 'margem bruta rs', 'margem bruta valor', 'lucro bruto'],
}

const LABEL: Record<Column, string> = {
  branch: 'Filial', branchName: 'Nome Filial', period: 'Mês/Ano', month: 'Mês', year: 'Ano',
  revenue: 'Venda Líquida', customers: 'Qtde Clientes', margin: 'Margem Bruta R$',
}

type Columns = Partial<Record<Column, number>>

function mapColumns(cells: string[]): Columns {
  const names = cells.map(normalize)
  const out: Columns = {}
  for (const c of Object.keys(ALIASES) as Column[]) {
    const i = ALIASES[c].map((a) => names.indexOf(a)).find((x) => x >= 0)
    if (i !== undefined) out[c] = i
  }
  return out
}

/** Colunas obrigatórias que faltam no cabeçalho. */
function missingColumns(c: Columns): string[] {
  const missing: string[] = []
  for (const k of ['branch', 'revenue', 'customers', 'margin'] as const) if (c[k] === undefined) missing.push(LABEL[k])
  if (c.period === undefined && (c.month === undefined || c.year === undefined)) missing.push('Mês/Ano (ou Mês e Ano)')
  return missing
}

/** "R$ 4.578,56", "10,44%", "73544.14" ou "4578" -> número; vazio ou inválido -> null. */
export function parseAmount(text: string): number | null {
  let t = text.replace(/R\$|%|\s/g, '')
  if (!t) return null
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

/** "Dez/2026", "dezembro 2026", "12/2026", "2026-12", "01/12/2026" ou data serial do Excel. */
export function parseMonth(text: string): Month | null {
  const t = text.trim()
  let m = /^(\d{4})-(\d{1,2})/.exec(t)
  if (m) return valid(Number(m[1]), Number(m[2]))
  m = /^(?:\d{1,2}\/)?(\d{1,2})\/(\d{4})$/.exec(t)
  if (m) return valid(Number(m[2]), Number(m[1]))
  if (/^\d{5}(\.\d+)?$/.test(t)) {
    const d = new Date(Math.round((Number(t) - 25569) * 86_400_000))
    return valid(d.getUTCFullYear(), d.getUTCMonth() + 1)
  }
  m = /^([a-z]+)\s*(\d{4})$/.exec(normalize(t).replace(/\s+/g, ' '))
  if (m) {
    const month = parseMonthName(m[1])
    return month ? valid(Number(m[2]), month) : null
  }
  return null
}

function valid(year: number, month: number): Month | null {
  return year >= 2000 && year <= 2100 && month >= 1 && month <= 12 ? monthKey(year, month) : null
}

/** "006" -> "6"; "6.0" -> "6"; sem dígitos -> "". */
export function branchCode(text: string): string {
  const t = text.trim().replace(/\.0+$/, '')
  return /^\d+$/.test(t) ? String(Number(t)) : ''
}

export interface SalesIssue {
  rowNumber: number
  message: string
}

export interface ParsedSales {
  records: Omit<SalesRecord, 'importedAt'>[]
  issues: SalesIssue[]
  /** Linhas de total e linhas sem filial, ignoradas sem erro. */
  ignored: number
}

/** Linha do cabeçalho (entre as 20 primeiras) com Filial e Venda Líquida; -1 se não houver. */
export function findSalesHeader(rows: SheetRow[]): number {
  return rows.slice(0, 20).findIndex((r) => {
    const c = mapColumns(r.cells)
    return c.branch !== undefined && c.revenue !== undefined
  })
}

/** Converte a aba. Lança erro se o cabeçalho não for de uma planilha de vendas. */
export function parseSales(rows: SheetRow[]): ParsedSales {
  const headerIndex = findSalesHeader(rows)
  if (headerIndex < 0) throw new Error('Não encontrei as colunas "Filial" e "Venda Líquida". Esta não parece a planilha de vendas por filial.')
  const columns = mapColumns(rows[headerIndex].cells)
  const missing = missingColumns(columns)
  if (missing.length) throw new Error(`Faltam colunas na planilha de vendas: ${missing.join(', ')}.`)

  const out: ParsedSales = { records: [], issues: [], ignored: 0 }
  const seen = new Set<string>()
  for (const row of rows.slice(headerIndex + 1)) {
    const cell = (c: Column) => (columns[c] === undefined ? '' : (row.cells[columns[c]] ?? '').trim())
    const branch = branchCode(cell('branch'))
    // "Total" e linhas sem filial são subtotais da exportação: os totais são recalculados no app.
    if (!branch) {
      out.ignored++
      continue
    }
    const issue = (message: string) => out.issues.push({ rowNumber: row.rowNumber, message })
    const month = columns.period !== undefined && cell('period')
      ? parseMonth(cell('period'))
      : parseMonth(`${cell('month')} ${cell('year')}`) ?? valid(Number(cell('year')), parseMonthName(normalize(cell('month'))) ?? 0)
    if (!month) {
      issue(`Mês não reconhecido: "${cell('period') || `${cell('month')} ${cell('year')}`.trim()}"`)
      continue
    }
    const [revenue, customers, margin] = [parseAmount(cell('revenue')), parseAmount(cell('customers')), parseAmount(cell('margin'))]
    if (revenue === null || customers === null || margin === null) {
      issue('Venda, clientes ou margem em branco ou em formato inválido')
      continue
    }
    const key = `${branch}|${month}`
    if (seen.has(key)) {
      issue(`Filial ${branch} repetida em ${month}: mantida só a primeira linha`)
      continue
    }
    seen.add(key)
    out.records.push({ branch, branchName: cell('branchName') || branch, month, revenue, customers, margin })
  }
  return out
}
