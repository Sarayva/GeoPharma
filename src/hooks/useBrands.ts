import { useMemo } from 'react'
import type { Establishment } from '../types/establishment'
import { compareText } from '../utils/text'

/** Bandeiras já cadastradas, para sugestão nos formulários. */
export function useBrands(items: Establishment[]): string[] {
  return useMemo(() => [...new Set(items.map((e) => e.brand).filter(Boolean))].sort(compareText), [items])
}
