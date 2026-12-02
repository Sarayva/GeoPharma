/**
 * Pressão competitiva sobre cada loja própria. Funções puras: tudo é calculado em memória a
 * partir de lojas e concorrentes ativos com coordenadas; nada é gravado.
 */
import type { AnalysisConfig, Pressure } from '../../constants/analysis'
import type { Establishment, Position } from '../../types/establishment'
import { getPosition } from '../../utils/coordinates'
import { isActive } from '../../utils/establishment'
import { normalize } from '../../utils/text'
import { addressKey } from '../validation/address'
import { coordinateKey } from '../validation/rules'
import { distanceMeters } from './distance'

export interface Nearby {
  establishment: Establishment
  meters: number
  /** 1: até R1 · 2: entre R1 e R2 · 3: entre R2 e R3 */
  ring: 1 | 2 | 3
}

export interface StoreAnalysis {
  store: Establishment
  nearestCompetitor: { establishment: Establishment; meters: number } | null
  nearestOwn: { establishment: Establishment; meters: number } | null
  /** Concorrentes até R1, até R2 e até R3 (acumulado). */
  counts: [number, number, number]
  /** Mesmas contagens, por bandeira. */
  byBrand: Record<string, [number, number, number]>
  /** Concorrentes até R3, do mais próximo ao mais distante. */
  nearby: Nearby[]
  score: number
  /** Preenchida por `classify`; null antes disso. */
  pressure: Pressure | null
  /** Motivos de imprecisão das distâncias (vazio = sem ressalva). */
  imprecise: string[]
}

type Located = { e: Establishment; p: Position }

const EDGE_TOLERANCE_M = 0.001

/** Só registros ativos e com coordenadas dentro da área de atuação. */
function located(list: Establishment[]): Located[] {
  const out: Located[] = []
  for (const e of list) {
    const p = getPosition(e)
    if (p && isActive(e)) out.push({ e, p })
  }
  return out
}

/**
 * Posição que ainda não foi conferida no mapa e veio de correção automática ou de
 * geocodificação. Posições informadas na planilha não contam: quase nenhuma tem conferência.
 */
export function locationDoubt(e: Establishment): string | null {
  if (e.locationConfirmedAt) return null
  if (e.locationSource === 'AUTO_CORRECTED') return 'coordenada corrigida automaticamente e não conferida'
  if (e.locationSource === 'GEOCODING') return 'posição por geocodificação não conferida'
  return null
}

const brandKey = (brand: string) => brand.trim() || '(sem bandeira)'

/**
 * Analisa uma loja própria. `suspect` permite acrescentar motivos calculados sobre a base
 * inteira (ex.: coordenada idêntica a outro registro).
 */
export function analyzeStore(
  store: Establishment,
  competitors: Establishment[],
  ownStores: Establishment[],
  config: AnalysisConfig,
  suspect: (e: Establishment) => string | null = locationDoubt,
): StoreAnalysis | null {
  const origin = getPosition(store)
  if (!origin || !isActive(store)) return null
  const [r1, r2, r3] = config.radii
  const [w1, w2, w3] = config.weights
  const result: StoreAnalysis = {
    store, nearestCompetitor: null, nearestOwn: null, counts: [0, 0, 0], byBrand: {}, nearby: [], score: 0, pressure: null, imprecise: [],
  }

  for (const { e, p } of located(competitors)) {
    if (e.type !== 'COMPETITOR') continue
    const meters = distanceMeters(origin, p)
    if (!result.nearestCompetitor || meters < result.nearestCompetitor.meters) result.nearestCompetitor = { establishment: e, meters }
    // Limites inclusivos, com 1 mm de tolerância para erros de ponto flutuante.
    const within = (r: number) => meters <= r + EDGE_TOLERANCE_M
    if (!within(r3)) continue
    const ring = within(r1) ? 1 : within(r2) ? 2 : 3
    result.nearby.push({ establishment: e, meters, ring })
    const brand = (result.byBrand[brandKey(e.brand)] ??= [0, 0, 0])
    for (let i = ring - 1; i < 3; i++) {
      result.counts[i]++
      brand[i]++
    }
    result.score += ring === 1 ? w1 : ring === 2 ? w2 : w3
  }
  result.nearby.sort((a, b) => a.meters - b.meters)

  for (const { e, p } of located(ownStores)) {
    if (e.id === store.id || e.type !== 'OWN') continue
    const meters = distanceMeters(origin, p)
    if (!result.nearestOwn || meters < result.nearestOwn.meters) result.nearestOwn = { establishment: e, meters }
  }

  const reasons = new Set<string>()
  const own = suspect(store)
  if (own) reasons.add(`loja: ${own}`)
  for (const n of result.nearby) {
    const why = suspect(n.establishment)
    if (why) reasons.add(`concorrente: ${why}`)
  }
  result.imprecise = [...reasons]
  return result
}

/**
 * Classifica as pontuações em Alta / Média / Baixa.
 * - Tercis: Baixa até o 1º tercil, Alta acima do 2º. Empates ficam sempre na mesma classe.
 * - Pontuação 0 é sempre Baixa. Se todas as pontuações forem iguais (e maiores que 0), Média.
 * - Com menos de 3 lojas, os tercis não fazem sentido: usa os limites fixos.
 */
export function classify(results: StoreAnalysis[], config: AnalysisConfig): StoreAnalysis[] {
  const scores = results.map((r) => r.score).sort((a, b) => a - b)
  const fixed = (s: number): Pressure => (s >= config.fixedLimits.high ? 'HIGH' : s >= config.fixedLimits.medium ? 'MEDIUM' : 'LOW')
  const useFixed = config.method === 'fixed' || scores.length < 3
  const rank = (p: number) => scores[Math.max(0, Math.ceil(p * scores.length) - 1)]
  const q1 = rank(1 / 3)
  const q2 = rank(2 / 3)
  const allEqual = scores.length > 0 && scores[0] === scores[scores.length - 1]
  return results.map((r) => {
    let pressure: Pressure
    if (r.score === 0) pressure = 'LOW'
    else if (useFixed) pressure = fixed(r.score)
    else if (allEqual) pressure = 'MEDIUM'
    else pressure = r.score <= q1 ? 'LOW' : r.score > q2 ? 'HIGH' : 'MEDIUM'
    return { ...r, pressure }
  })
}

export interface AnalysisOptions {
  /** Considera só os concorrentes desta bandeira (comparação sem acento e caixa). */
  brand?: string
}

/** Ids com coordenada idêntica (5 casas) a outro registro de endereço diferente. */
function identicalCoordinates(items: Establishment[]): Set<string> {
  const groups = new Map<string, Establishment[]>()
  for (const { e, p } of located(items)) {
    const k = coordinateKey(p.latitude, p.longitude)
    groups.set(k, [...(groups.get(k) ?? []), e])
  }
  const ids = new Set<string>()
  for (const g of groups.values())
    for (const e of g) if (g.some((o) => o.id !== e.id && addressKey(o) !== addressKey(e))) ids.add(e.id)
  return ids
}

/** Analisa todas as lojas próprias ativas com coordenadas e classifica. */
export function analyzeAll(items: Establishment[], config: AnalysisConfig, options: AnalysisOptions = {}): StoreAnalysis[] {
  const own = items.filter((e) => e.type === 'OWN')
  const brand = options.brand ? normalize(options.brand) : ''
  const competitors = items.filter((e) => e.type === 'COMPETITOR' && (!brand || normalize(e.brand) === brand))
  const copies = identicalCoordinates(items)
  const suspect = (e: Establishment) => locationDoubt(e) ?? (copies.has(e.id) ? 'coordenada idêntica a outro registro' : null)
  const results: StoreAnalysis[] = []
  for (const store of own) {
    const r = analyzeStore(store, competitors, own, config, suspect)
    if (r) results.push(r)
  }
  return classify(results, config)
}
