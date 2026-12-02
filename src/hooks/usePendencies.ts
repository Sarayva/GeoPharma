import { useCallback, useMemo } from 'react'
import { pendenciesOf, type Issue } from '../services/validation/rules'
import type { Establishment } from '../types/establishment'

const NONE: Issue[] = []

/** Pendências de todos os registros, recalculadas a cada mudança nos dados (nunca gravadas). */
export function usePendencies(items: Establishment[]) {
  const map = useMemo(() => pendenciesOf(items), [items])
  const issuesOf = useCallback((e: Establishment) => map.get(e.id) ?? NONE, [map])
  const withPendencies = useMemo(() => [...map.values()].filter((l) => l.length > 0).length, [map])
  return { issuesOf, withPendencies }
}
