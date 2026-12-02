import { useCallback, useMemo } from 'react'
import { pendenciesOf, type Issue } from '../services/validation/rules'
import type { Establishment } from '../types/establishment'
import { isActive } from '../utils/establishment'

const NONE: Issue[] = []

/** Pendências de todos os registros, recalculadas a cada mudança nos dados (nunca gravadas). */
export function usePendencies(items: Establishment[]) {
  const map = useMemo(() => pendenciesOf(items), [items])
  const issuesOf = useCallback((e: Establishment) => map.get(e.id) ?? NONE, [map])
  // Inativos não entram no indicador do Dashboard.
  const withPendencies = useMemo(() => items.filter((e) => isActive(e) && (map.get(e.id)?.length ?? 0) > 0).length, [items, map])
  return { issuesOf, withPendencies }
}
