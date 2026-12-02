import type { ImportRecord } from '../../types/establishment'
import type { SalesLinks, SalesRecord } from '../../types/sales'
import { db } from './db'
import { touchLastChange } from './settings'

export const SALES_LINKS_KEY = 'salesLinks'

export async function getSalesLinks(): Promise<SalesLinks> {
  return ((await db.settings.get(SALES_LINKS_KEY))?.value as SalesLinks | undefined) ?? {}
}

/** Decisão manual de uma filial: id da loja, IGNORE_BRANCH, ou null para voltar ao automático. */
export function setSalesLink(branch: string, value: string | null): Promise<void> {
  return db.transaction('rw', db.settings, async () => {
    const links = { ...(await getSalesLinks()) }
    if (value) links[branch] = value
    else delete links[branch]
    await db.settings.put({ key: SALES_LINKS_KEY, value: links })
    await touchLastChange()
  })
}

/** Meses do arquivo que já têm dados gravados (serão substituídos). */
export async function existingMonths(months: string[]): Promise<string[]> {
  const found = await db.sales.where('month').anyOf(months).toArray()
  return [...new Set(found.map((r) => r.month))].sort()
}

/**
 * Grava a planilha de vendas em uma transação. O arquivo vale como a versão completa de cada
 * mês que ele contém: os dados anteriores desses meses são apagados antes (filial que sumiu
 * do mês não fica com valor antigo). Meses fora do arquivo não mudam.
 */
export function saveSales(records: SalesRecord[], meta: Omit<ImportRecord, 'created' | 'updated'>): Promise<{ created: number; updated: number }> {
  return db.transaction('rw', db.sales, db.imports, db.settings, async () => {
    const months = [...new Set(records.map((r) => r.month))]
    const before = await db.sales.where('month').anyOf(months).toArray()
    const old = new Set(before.map((r) => `${r.branch}|${r.month}`))
    await db.sales.where('month').anyOf(months).delete()
    await db.sales.bulkPut(records)
    const updated = records.filter((r) => old.has(`${r.branch}|${r.month}`)).length
    const counts = { created: records.length - updated, updated }
    await db.imports.add({ ...meta, ...counts })
    await touchLastChange()
    return counts
  })
}

export function clearSales(): Promise<void> {
  return db.transaction('rw', db.sales, db.settings, async () => {
    await db.sales.clear()
    await touchLastChange()
  })
}
