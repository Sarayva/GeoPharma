import { useCallback, useEffect, useMemo, useState } from 'react'
import { findBrick, loadBricks, type Brick } from '../services/bricks/bricks'
import type { Establishment } from '../types/establishment'
import { getPosition } from '../utils/coordinates'
import { errorMessage } from '../utils/text'

/**
 * Bricks e o brick de cada estabelecimento. O brick é derivado das coordenadas e recalculado
 * em memória a cada mudança nos dados; nunca é gravado, para não ficar desatualizado.
 */
export function useBricks(items: Establishment[]) {
  const [bricks, setBricks] = useState<Brick[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    loadBricks()
      .then((b) => active && setBricks(b))
      .catch((e) => active && setError(errorMessage(e)))
    return () => { active = false }
  }, [])

  const index = useMemo(() => {
    const map = new Map<string, Brick | null>()
    if (!bricks) return map
    for (const e of items) {
      const p = getPosition(e)
      if (p) map.set(e.id, findBrick(bricks, p.latitude, p.longitude))
    }
    return map
  }, [items, bricks])

  /** Brick do estabelecimento; null se fora dos bricks, sem coordenadas ou ainda carregando. */
  const brickOf = useCallback((e: Establishment) => index.get(e.id) ?? null, [index])

  return { bricks, error, brickOf }
}
