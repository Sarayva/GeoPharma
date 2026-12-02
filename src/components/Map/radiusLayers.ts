import type maplibregl from '../../services/maplibre'
import type { GeoJSONSource } from '../../services/maplibre'
import { MAP_FONT } from '../../constants/map'
import { destination } from '../../services/analysis/distance'
import type { Position } from '../../types/establishment'

export interface Rings {
  center: Position
  radii: number[]
}

const SOURCE = 'gp-radii'
const LABELS = 'gp-radii-labels'
const LINE = 'gp-radii-line'
const TEXT = 'gp-radii-text'
const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }

const label = (m: number) => (m >= 1000 ? `${(m / 1000).toLocaleString('pt-BR')} km` : `${m} m`)

function circle(center: Position, meters: number): GeoJSON.Position[] {
  const ring: GeoJSON.Position[] = []
  for (let i = 0; i <= 72; i++) {
    const p = destination(center, meters, (i * 360) / 72)
    ring.push([p.longitude, p.latitude])
  }
  return ring
}

function toData(rings: Rings | null) {
  if (!rings) return { lines: EMPTY, labels: EMPTY }
  return {
    lines: {
      type: 'FeatureCollection',
      features: rings.radii.map((m) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: circle(rings.center, m) } })),
    } as GeoJSON.FeatureCollection,
    labels: {
      type: 'FeatureCollection',
      features: rings.radii.map((m) => {
        const p = destination(rings.center, m, 0)
        return { type: 'Feature', properties: { text: label(m) }, geometry: { type: 'Point', coordinates: [p.longitude, p.latitude] } }
      }),
    } as GeoJSON.FeatureCollection,
  }
}

/** Contornos discretos dos raios R1/R2/R3 com rótulos de distância, abaixo dos marcadores. */
export function addRadiusLayers(map: maplibregl.Map, rings: Rings | null, beforeId: string) {
  if (map.getSource(SOURCE)) return
  const css = getComputedStyle(document.documentElement)
  const color = css.getPropertyValue('--muted').trim() || '#55676f'
  const halo = css.getPropertyValue('--surface').trim() || '#ffffff'
  const before = map.getLayer(beforeId) ? beforeId : undefined
  const { lines, labels } = toData(rings)
  map.addSource(SOURCE, { type: 'geojson', data: lines })
  map.addLayer({ id: LINE, type: 'line', source: SOURCE, paint: { 'line-color': color, 'line-width': 1.4, 'line-dasharray': [3, 2], 'line-opacity': 0.9 } }, before)
  if (map.getStyle().glyphs) {
    map.addSource(LABELS, { type: 'geojson', data: labels })
    map.addLayer({
      id: TEXT,
      type: 'symbol',
      source: LABELS,
      layout: { 'text-field': ['get', 'text'], 'text-font': MAP_FONT, 'text-size': 11, 'text-anchor': 'bottom', 'text-allow-overlap': true },
      paint: { 'text-color': color, 'text-halo-color': halo, 'text-halo-width': 1.5 },
    }, before)
  }
}

export function setRadii(map: maplibregl.Map, rings: Rings | null) {
  const { lines, labels } = toData(rings)
  ;(map.getSource(SOURCE) as GeoJSONSource | undefined)?.setData(lines)
  ;(map.getSource(LABELS) as GeoJSONSource | undefined)?.setData(labels)
}

/** Retângulo que contém o maior raio, para enquadrar. */
export function ringsBounds(rings: Rings): [[number, number], [number, number]] {
  const r = Math.max(...rings.radii)
  const n = destination(rings.center, r, 0)
  const s = destination(rings.center, r, 180)
  const e = destination(rings.center, r, 90)
  const w = destination(rings.center, r, 270)
  return [[w.longitude, s.latitude], [e.longitude, n.latitude]]
}
