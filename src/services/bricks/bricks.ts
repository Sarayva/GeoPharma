import booleanPointInPolygon from '@turf/boolean-point-in-polygon'

type Area = GeoJSON.Polygon | GeoJSON.MultiPolygon

/** Brick IQVIA, gerado por scripts/build-bricks.mjs. */
export interface Brick {
  code: string
  /** Nome oficial da IQVIA (DESFINAL_BRICK). */
  name: string
  /** Nome amigável para exibição. */
  label: string
  uf: string
  geometry: Area
  bbox: [number, number, number, number]
  /** Ponto interno, longe das bordas, para o rótulo no mapa. */
  labelPoint: [number, number]
}

export const BRICKS_URL = `${import.meta.env.BASE_URL}data/bricks_fsp.geojson`

const polygonsOf = (g: Area) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)

function bboxOf(g: Area): Brick['bbox'] {
  const b: Brick['bbox'] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of polygonsOf(g).flatMap((p) => p[0])) {
    b[0] = Math.min(b[0], x)
    b[1] = Math.min(b[1], y)
    b[2] = Math.max(b[2], x)
    b[3] = Math.max(b[3], y)
  }
  return b
}

function ringArea(ring: GeoJSON.Position[]): number {
  let a = 0
  for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
  return Math.abs(a / 2)
}

function distanceToRing([x, y]: number[], ring: GeoJSON.Position[]): number {
  let min = Infinity
  for (let i = 0; i < ring.length - 1; i++) {
    const [ax, ay] = ring[i]
    const [bx, by] = ring[i + 1]
    const dx = bx - ax
    const dy = by - ay
    const len = dx * dx + dy * dy
    const t = len ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len)) : 0
    min = Math.min(min, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)))
  }
  return min
}

/**
 * Ponto interno mais distante das bordas do maior polígono (busca em grade com refinamento).
 * O centróide simples pode cair fora de polígonos côncavos.
 */
function findLabelPoint(g: Area): [number, number] {
  const polygon = polygonsOf(g).reduce((a, b) => (ringArea(b[0]) > ringArea(a[0]) ? b : a))
  const shape: GeoJSON.Polygon = { type: 'Polygon', coordinates: polygon }
  let [minX, minY, maxX, maxY] = bboxOf(shape)
  let best: [number, number] = polygon[0][0] as [number, number]
  let bestDistance = -1
  for (let round = 0; round < 3; round++) {
    const stepX = (maxX - minX) / 20
    const stepY = (maxY - minY) / 20
    for (let x = minX; x <= maxX; x += stepX)
      for (let y = minY; y <= maxY; y += stepY) {
        if (!booleanPointInPolygon([x, y], shape)) continue
        const d = Math.min(...polygon.map((ring) => distanceToRing([x, y], ring)))
        if (d > bestDistance) [best, bestDistance] = [[x, y], d]
      }
    ;[minX, minY, maxX, maxY] = [best[0] - stepX, best[1] - stepY, best[0] + stepX, best[1] + stepY]
  }
  return best
}

/** Valida e prepara o GeoJSON publicado. */
export function parseBricks(data: unknown): Brick[] {
  const features = (data as GeoJSON.FeatureCollection | null)?.features
  if (!Array.isArray(features)) throw new Error('Arquivo de bricks inválido.')
  return features
    .filter((f) => f.geometry?.type === 'Polygon' || f.geometry?.type === 'MultiPolygon')
    .map((f) => {
      const p = f.properties ?? {}
      const geometry = f.geometry as Area
      return {
        code: String(p.code),
        name: String(p.name ?? ''),
        label: String(p.label ?? p.name ?? ''),
        uf: String(p.uf ?? ''),
        geometry,
        bbox: bboxOf(geometry),
        labelPoint: findLabelPoint(geometry),
      }
    })
    .sort((a, b) => a.code.localeCompare(b.code, 'pt-BR', { numeric: true }))
}

/** Brick que contém o ponto, ou null se estiver fora de todos. */
export function findBrick(bricks: Brick[], latitude: number, longitude: number): Brick | null {
  for (const b of bricks) {
    const [minX, minY, maxX, maxY] = b.bbox
    if (longitude < minX || longitude > maxX || latitude < minY || latitude > maxY) continue
    if (booleanPointInPolygon([longitude, latitude], b.geometry)) return b
  }
  return null
}

let loading: Promise<Brick[]> | null = null
let loaded: Brick[] | null = null

/** Carrega os bricks uma única vez; falhas permitem nova tentativa. */
export function loadBricks(): Promise<Brick[]> {
  loading ??= fetch(BRICKS_URL)
    .then((r) => {
      if (!r.ok) throw new Error(`Não foi possível carregar os bricks (erro ${r.status}).`)
      return r.json()
    })
    .then(parseBricks)
    .then((bricks) => (loaded = bricks))
    .catch((e) => {
      loading = null
      throw e
    })
  return loading
}

/** Brick do ponto a partir dos bricks já carregados (null se não carregados ou fora). */
export function getBrickForPoint(latitude: number, longitude: number): Brick | null {
  return loaded ? findBrick(loaded, latitude, longitude) : null
}

export const brickTitle = (b: Brick) => `${b.code} – ${b.label}`
