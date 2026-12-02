import maplibregl, { type StyleSpecification } from '../../services/maplibre'
import type { Theme } from '../../hooks/useTheme'
import type { Establishment } from '../../types/establishment'
import { getPosition } from '../../utils/coordinates'

export const SOURCE = 'establishments'
export const POINTS = 'gp-points'
export const CLUSTERS = 'gp-clusters'

/** Usado se o mapa base não puder ser carregado: os marcadores continuam visíveis. */
export const blankStyle = (theme: Theme): StyleSpecification => ({
  version: 8,
  sources: {},
  layers: [{ id: 'bg', type: 'background', paint: { 'background-color': theme === 'dark' ? '#1b252b' : '#e9eef0' } }],
})

/** `icon`: id da imagem do marcador (ícone da rede); sem ele, o símbolo padrão do tipo. */
export function toGeoJSON(items: Establishment[], icon: (e: Establishment) => string = (e) => e.type): GeoJSON.FeatureCollection<GeoJSON.Point> {
  const features: GeoJSON.Feature<GeoJSON.Point>[] = []
  for (const e of items) {
    const p = getPosition(e)
    if (p)
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [p.longitude, p.latitude] },
        properties: { id: e.id, type: e.type, icon: icon(e) },
      })
  }
  return { type: 'FeatureCollection', features }
}

export function fitTo(map: maplibregl.Map, data: GeoJSON.FeatureCollection<GeoJSON.Point>, animate: boolean) {
  if (!data.features.length) return
  const bounds = new maplibregl.LngLatBounds()
  for (const f of data.features) bounds.extend(f.geometry.coordinates as [number, number])
  const left = map.getContainer().clientWidth > 800 ? 300 : 50 // painel de filtros
  map.fitBounds(bounds, { padding: { top: 70, bottom: 70, right: 50, left }, maxZoom: 14, animate })
}

/** Esmaece os pontos fora do destaque (concorrentes além de R3 quando os raios estão ligados). */
export function applyHighlight(map: maplibregl.Map, highlight: Set<string> | null) {
  if (!map.getLayer(POINTS)) return
  map.setPaintProperty(POINTS, 'icon-opacity', highlight ? ['case', ['in', ['get', 'id'], ['literal', [...highlight]]], 1, 0.25] : 1)
  map.setPaintProperty(CLUSTERS, 'icon-opacity', highlight ? 0.3 : 1)
}
