import type maplibregl from '../../services/maplibre'
import type { Brick } from '../../services/bricks/bricks'
import { MAP_FONT } from '../../constants/map'

export const BRICK_SOURCE = 'bricks'
export const BRICK_LABEL_SOURCE = 'bricks-labels'
export const BRICK_FILL = 'gp-bricks-fill'
const BRICK_LINE = 'gp-bricks-line'
const BRICK_LABEL = 'gp-bricks-label'
/** Contorno reforçado do brick aberto no painel. */
const BRICK_SELECTED = 'gp-bricks-selected'
const LAYERS = [BRICK_FILL, BRICK_LINE, BRICK_SELECTED, BRICK_LABEL]
const selectedFilter = (code: string | null): maplibregl.FilterSpecification => ['==', ['get', 'code'], code ?? '']
const LABEL_MIN_ZOOM = 10

/** Cores das variáveis --brick-* do tema atual (o MapLibre não lê CSS). */
function themeColors() {
  const css = getComputedStyle(document.documentElement)
  const v = (name: string) => css.getPropertyValue(name).trim()
  return { fill: v('--brick-fill'), line: v('--brick-line'), text: v('--brick-text'), halo: v('--brick-halo') }
}

function toFeatures(bricks: Brick[]) {
  return {
    areas: {
      type: 'FeatureCollection',
      features: bricks.map((b) => ({ type: 'Feature', geometry: b.geometry, properties: { code: b.code } })),
    } as GeoJSON.FeatureCollection,
    labels: {
      type: 'FeatureCollection',
      features: bricks.map((b) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: b.labelPoint },
        properties: { text: `${b.code} – ${b.label}` },
      })),
    } as GeoJSON.FeatureCollection,
  }
}

/**
 * Adiciona a camada de bricks abaixo dos marcadores (antes de `beforeId`). Idempotente:
 * chamada a cada carregamento de estilo e quando os bricks chegam.
 */
export function addBrickLayers(map: maplibregl.Map, bricks: Brick[], visible: boolean, beforeId: string, selected: string | null) {
  if (map.getSource(BRICK_SOURCE)) return
  const { areas, labels } = toFeatures(bricks)
  const colors = themeColors()
  const visibility = visible ? 'visible' : 'none'
  const before = map.getLayer(beforeId) ? beforeId : undefined
  map.addSource(BRICK_SOURCE, { type: 'geojson', data: areas })
  map.addLayer({
    id: BRICK_FILL,
    type: 'fill',
    source: BRICK_SOURCE,
    layout: { visibility },
    paint: { 'fill-color': colors.fill, 'fill-opacity': 0.08 },
  }, before)
  map.addLayer({
    id: BRICK_LINE,
    type: 'line',
    source: BRICK_SOURCE,
    layout: { visibility, 'line-join': 'round' },
    paint: { 'line-color': colors.line, 'line-width': 1.5 },
  }, before)
  map.addLayer({
    id: BRICK_SELECTED,
    type: 'line',
    source: BRICK_SOURCE,
    filter: selectedFilter(selected),
    layout: { visibility, 'line-join': 'round' },
    paint: { 'line-color': colors.line, 'line-width': 4 },
  }, before)
  // Rótulos dependem das fontes do mapa base; sem elas (mapa base fora do ar), ficam de fora.
  if (map.getStyle().glyphs) {
    map.addSource(BRICK_LABEL_SOURCE, { type: 'geojson', data: labels })
    map.addLayer({
      id: BRICK_LABEL,
      type: 'symbol',
      source: BRICK_LABEL_SOURCE,
      minzoom: LABEL_MIN_ZOOM,
      layout: {
        visibility,
        'text-field': ['get', 'text'],
        'text-font': MAP_FONT,
        'text-size': 12,
        'text-max-width': 9,
      },
      paint: { 'text-color': colors.text, 'text-halo-color': colors.halo, 'text-halo-width': 1.5 },
    }, before)
  }
}

export function setBrickVisibility(map: maplibregl.Map, visible: boolean) {
  for (const id of LAYERS) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none')
}

export function setSelectedBrick(map: maplibregl.Map, code: string | null) {
  if (map.getLayer(BRICK_SELECTED)) map.setFilter(BRICK_SELECTED, selectedFilter(code))
}
