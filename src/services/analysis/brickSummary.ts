import type { Brick } from '../bricks/bricks'
import type { Establishment } from '../../types/establishment'
import { getPosition } from '../../utils/coordinates'
import { isActive } from '../../utils/establishment'
import { compareText, normalize } from '../../utils/text'
import type { StoreAnalysis } from './competition'

export interface BrickSummary {
  code: string
  label: string
  /** Lojas próprias (FSP) ativas no brick. */
  own: number
  competitors: number
  competitorsByBrand: Record<string, number>
  /** Lojas FSP ÷ (lojas FSP + concorrentes), em %. null se o brick não tem estabelecimentos. */
  share: number | null
  /** Pontuação média das lojas FSP do brick. null se não há loja FSP. */
  meanScore: number | null
}

export const OUTSIDE_BRICK = { code: '—', label: 'Fora dos bricks mapeados' }

/** Resumo por brick, a partir dos estabelecimentos ativos com coordenadas. */
export function summarizeBricks(
  items: Establishment[],
  results: StoreAnalysis[],
  bricks: Brick[],
  brickOf: (e: Establishment) => { code: string } | null,
  brand = '',
): BrickSummary[] {
  const scoreOf = new Map(results.map((r) => [r.store.id, r.score]))
  const rows = new Map<string, BrickSummary & { scores: number[] }>()
  const row = (code: string, label: string) => {
    let r = rows.get(code)
    if (!r) rows.set(code, (r = { code, label, own: 0, competitors: 0, competitorsByBrand: {}, share: null, meanScore: null, scores: [] }))
    return r
  }
  for (const b of bricks) row(b.code, b.label)
  for (const e of items) {
    if (!isActive(e) || !getPosition(e)) continue
    if (e.type === 'COMPETITOR' && brand && normalize(e.brand) !== normalize(brand)) continue
    const brick = brickOf(e)
    const r = brick ? row(brick.code, bricks.find((b) => b.code === brick.code)?.label ?? brick.code) : row(OUTSIDE_BRICK.code, OUTSIDE_BRICK.label)
    if (e.type === 'OWN') {
      r.own++
      const s = scoreOf.get(e.id)
      if (s !== undefined) r.scores.push(s)
    } else {
      r.competitors++
      const key = e.brand.trim() || '(sem bandeira)'
      r.competitorsByBrand[key] = (r.competitorsByBrand[key] ?? 0) + 1
    }
  }
  return [...rows.values()]
    .filter((r) => r.code !== OUTSIDE_BRICK.code || r.own + r.competitors > 0)
    .map(({ scores, ...r }) => ({
      ...r,
      share: r.own + r.competitors ? (100 * r.own) / (r.own + r.competitors) : null,
      meanScore: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
    }))
    .sort((a, b) => (a.code === OUTSIDE_BRICK.code ? 1 : b.code === OUTSIDE_BRICK.code ? -1 : compareText(a.code, b.code)))
}
