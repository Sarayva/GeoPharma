import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useMemo } from 'react'
import { buildView, type SalesView } from '../services/sales/aggregate'
import { matchBranches, type Branch } from '../services/sales/matching'
import { currentMonth } from '../services/sales/periods'
import { db } from '../services/storage/db'
import { getSalesLinks } from '../services/storage/sales'
import type { Establishment } from '../types/establishment'
import type { Month, SalesPeriod, SalesRecord } from '../types/sales'
import { compareText } from '../utils/text'

const NONE: SalesRecord[] = []

/** Branches distintas, com o nome mais recente de cada uma. */
function branchesOf(records: SalesRecord[]): Branch[] {
  const latest = new Map<string, SalesRecord>()
  for (const r of records) {
    const cur = latest.get(r.branch)
    if (!cur || r.month > cur.month) latest.set(r.branch, r)
  }
  return [...latest.values()]
    .map((r) => ({ branch: r.branch, name: r.branchName }))
    .sort((a, b) => compareText(a.branch, b.branch))
}

/**
 * Vendas gravadas, ligação filial -> loja e meses disponíveis. Atualiza a cada gravação.
 * Meses do mês corrente em diante ficam guardados, mas fora de `months` e das análises.
 */
export function useSales(items: Establishment[]) {
  const data = useLiveQuery(async () => ({ records: await db.sales.toArray(), links: await getSalesLinks() }), [])
  const records = data?.records ?? NONE

  return useMemo(() => {
    const branches = branchesOf(records)
    const matches = matchBranches(branches, items, data?.links ?? {})
    const storeOfBranch = new Map<string, string>()
    const branchOfStore = new Map<string, string>()
    for (const m of matches.values())
      if (m.storeId && !m.ignored) {
        storeOfBranch.set(m.branch, m.storeId)
        branchOfStore.set(m.storeId, m.branch)
      }
    const now = currentMonth()
    const all = [...new Set(records.map((r) => r.month))].sort()
    const months = all.filter((m) => m < now)
    return {
      loading: !data,
      records,
      branches,
      matches,
      storeOfBranch,
      branchOfStore,
      /** Filiais que entram nos totais (tudo, menos as marcadas como "não é loja"). */
      include: (branch: string) => !matches.get(branch)?.ignored,
      /** Meses fechados com dados, em ordem. */
      months,
      lastClosed: (months.at(-1) ?? null) as Month | null,
      /** Meses gravados a partir do mês corrente (parciais, fora das análises). */
      openMonths: all.filter((m) => m >= now),
      /** Filiais sem loja ligada e não ignoradas. */
      unlinked: [...matches.values()].filter((m) => !m.storeId && !m.ignored),
    }
  }, [records, items, data])
}

export type SalesData = ReturnType<typeof useSales>

/** Visão do período escolhido (uma linha por filial) a partir dos dados de `useSales`. */
export function useSalesView(sales: SalesData, period: SalesPeriod): SalesView | null {
  const { records, lastClosed, include } = sales
  return useMemo(() => buildView(records, period, lastClosed, include), [records, period, lastClosed, include])
}

/** Linha de vendas de uma loja própria no período (ou null se a loja não tem filial ligada). */
export function useStoreSales(sales: SalesData, view: SalesView | null) {
  return useCallback(
    (storeId: string) => {
      const branch = sales.branchOfStore.get(storeId)
      return branch && view ? (view.byBranch.get(branch) ?? null) : null
    },
    [sales.branchOfStore, view],
  )
}
