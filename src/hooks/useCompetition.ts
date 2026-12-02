import { useMemo } from 'react'
import type { AnalysisConfig } from '../constants/analysis'
import { analyzeAll, type StoreAnalysis } from '../services/analysis/competition'
import type { Establishment } from '../types/establishment'

/** Análise de concorrência memoizada: recalcula só quando dados, configuração ou bandeira mudam. */
export function useCompetition(items: Establishment[], config: AnalysisConfig, brand = '') {
  return useMemo(() => {
    const results = analyzeAll(items, config, { brand })
    const byStore = new Map<string, StoreAnalysis>(results.map((r) => [r.store.id, r]))
    return { results, byStore }
  }, [items, config, brand])
}
