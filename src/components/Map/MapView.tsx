import maplibregl, { type GeoJSONSource, type StyleSpecification } from '../../services/maplibre'
import { memo, useEffect, useRef, useState } from 'react'
import { CLUSTER_MAX_ZOOM, CLUSTER_RADIUS, DEFAULT_CENTER, DEFAULT_ZOOM, FOCUS_ZOOM, MAP_STYLES } from '../../constants/map'
import type { Theme } from '../../hooks/useTheme'
import type { Establishment, Position } from '../../types/establishment'
import type { Brick } from '../../services/bricks/bricks'
import { getPosition, isValidPosition, roundCoordinate } from '../../utils/coordinates'
import { addBrickLayers, BRICK_FILL, setBrickVisibility } from './brickLayers'
import { createMarkerImage } from './markerImages'

interface Props {
  items: Establishment[]
  theme: Theme
  /** Polígonos dos bricks; null enquanto carregam. */
  bricks: Brick[] | null
  showBricks: boolean
  /** Conteúdo do popup ao clicar em um brick. */
  describeBrick: (code: string) => Node
  selectedId: string | null
  /** Posição em edição: exibe um marcador arrastável. */
  draft: Position | null
  /** Em modo de marcação, o clique define uma posição em vez de selecionar. */
  picking: boolean
  /** Muda de identidade quando o mapa deve ir até a posição. */
  focus: Position | null
  onSelect: (id: string | null) => void
  onPick: (p: Position) => void
}

const SOURCE = 'establishments'
const POINTS = 'gp-points'
const CLUSTERS = 'gp-clusters'

/** Usado se o mapa base não puder ser carregado: os marcadores continuam visíveis. */
const blankStyle = (theme: Theme): StyleSpecification => ({
  version: 8,
  sources: {},
  layers: [{ id: 'bg', type: 'background', paint: { 'background-color': theme === 'dark' ? '#1b252b' : '#e9eef0' } }],
})

function toGeoJSON(items: Establishment[]): GeoJSON.FeatureCollection<GeoJSON.Point> {
  const features: GeoJSON.Feature<GeoJSON.Point>[] = []
  for (const e of items) {
    const p = getPosition(e)
    if (p)
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [p.longitude, p.latitude] },
        properties: { id: e.id, type: e.type },
      })
  }
  return { type: 'FeatureCollection', features }
}

function fitTo(map: maplibregl.Map, data: GeoJSON.FeatureCollection<GeoJSON.Point>, animate: boolean) {
  if (!data.features.length) return
  const bounds = new maplibregl.LngLatBounds()
  for (const f of data.features) bounds.extend(f.geometry.coordinates as [number, number])
  const left = map.getContainer().clientWidth > 800 ? 300 : 50 // painel de filtros
  map.fitBounds(bounds, { padding: { top: 70, bottom: 70, right: 50, left }, maxZoom: 14, animate })
}

// Última câmera, preservada ao navegar entre telas.
let lastCamera: { center: [number, number]; zoom: number } | null = null

function MapViewInner(props: Props) {
  const { items, theme, bricks, showBricks, selectedId, draft, picking, focus } = props
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const markerRef = useRef<maplibregl.Marker | null>(null)
  const popupRef = useRef<maplibregl.Popup | null>(null)
  const dataRef = useRef(toGeoJSON([]))
  const propsRef = useRef(props)
  propsRef.current = props
  const styleTheme = useRef(theme)
  const [problem, setProblem] = useState('')

  useEffect(() => {
    let map: maplibregl.Map
    try {
      map = new maplibregl.Map({
        container: container.current!,
        style: MAP_STYLES[styleTheme.current],
        center: lastCamera?.center ?? DEFAULT_CENTER,
        zoom: lastCamera?.zoom ?? DEFAULT_ZOOM,
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
      })
    } catch {
      setProblem('Não foi possível iniciar o mapa. Verifique se o WebGL está habilitado no navegador.')
      return
    }
    mapRef.current = map
    map.touchZoomRotate.disableRotation()
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right')
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left')

    map.setMissingStyleImageResolver((id) => {
      const made = createMarkerImage(id)
      if (made && !map.hasImage(id)) map.addImage(id, made.image, { pixelRatio: made.pixelRatio })
    })

    let styleReady = false
    let fallback = false
    const useFallback = () => {
      if (styleReady || fallback) return
      fallback = true
      setProblem('Mapa base indisponível. Os estabelecimentos continuam visíveis.')
      map.setStyle(blankStyle(styleTheme.current), { diff: false })
    }
    map.on('styledataloading', () => { styleReady = false })
    map.on('error', (e) => {
      if (!styleReady) useFallback()
      else console.warn('Mapa:', e.error?.message)
    })
    const styleTimer = setTimeout(useFallback, 15_000)

    map.on('style.load', () => {
      styleReady = true
      if (!fallback) setProblem('')
      fallback = false
      map.addSource(SOURCE, {
        type: 'geojson',
        data: dataRef.current,
        cluster: true,
        clusterRadius: CLUSTER_RADIUS,
        clusterMaxZoom: CLUSTER_MAX_ZOOM,
        clusterProperties: { own: ['+', ['case', ['==', ['get', 'type'], 'OWN'], 1, 0]] },
      })
      map.addLayer({
        id: 'gp-selected',
        type: 'circle',
        source: SOURCE,
        filter: ['==', ['get', 'id'], propsRef.current.selectedId ?? ''],
        paint: {
          'circle-radius': 21,
          'circle-color': '#f5b700',
          'circle-opacity': 0.4,
          'circle-stroke-color': '#f5b700',
          'circle-stroke-width': 2,
        },
      })
      map.addLayer({
        id: POINTS,
        type: 'symbol',
        source: SOURCE,
        filter: ['!', ['has', 'point_count']],
        layout: {
          'icon-image': ['get', 'type'],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      })
      map.addLayer({
        id: CLUSTERS,
        type: 'symbol',
        source: SOURCE,
        filter: ['has', 'point_count'],
        layout: {
          'icon-image': ['concat', 'cluster|', ['to-string', ['get', 'own']], '|', ['to-string', ['get', 'point_count']]],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      })
      const p = propsRef.current
      if (p.bricks) addBrickLayers(map, p.bricks, p.showBricks, 'gp-selected')
    })

    map.on('click', async (e) => {
      const p = propsRef.current
      if (p.picking) {
        const lngLat = e.lngLat.wrap()
        p.onPick({ latitude: roundCoordinate(lngLat.lat), longitude: roundCoordinate(lngLat.lng) })
        return
      }
      if (!map.getLayer(POINTS)) return
      const hits = map.queryRenderedFeatures(e.point, { layers: [CLUSTERS, POINTS] })
      const cluster = hits.find((f) => f.properties.cluster_id !== undefined)
      if (cluster) {
        const source = map.getSource(SOURCE) as GeoJSONSource
        const center = (cluster.geometry as GeoJSON.Point).coordinates as [number, number]
        const zoom = await source.getClusterExpansionZoom(cluster.properties.cluster_id)
        map.easeTo({ center, zoom: zoom + 0.3 })
        return
      }
      // Pontos sobrepostos: cada clique alterna para o próximo.
      const ids = [...new Set(hits.map((f) => f.properties.id as string))]
      p.onSelect(ids.length ? ids[(ids.indexOf(p.selectedId ?? '') + 1) % ids.length] : null)
      popupRef.current?.remove()
      if (ids.length || !p.showBricks || !map.getLayer(BRICK_FILL)) return
      const brick = map.queryRenderedFeatures(e.point, { layers: [BRICK_FILL] })[0]
      if (brick)
        popupRef.current = new maplibregl.Popup({ maxWidth: '280px', className: 'brick-popup' })
          .setLngLat(e.lngLat)
          .setDOMContent(p.describeBrick(String(brick.properties.code)))
          .addTo(map)
    })
    map.on('mousemove', (e) => {
      if (propsRef.current.picking || !map.getLayer(POINTS)) {
        map.getCanvas().style.cursor = propsRef.current.picking ? 'crosshair' : ''
        return
      }
      const hit = map.queryRenderedFeatures(e.point, { layers: [CLUSTERS, POINTS] }).length > 0
      map.getCanvas().style.cursor = hit ? 'pointer' : ''
    })
    map.on('moveend', () => {
      const c = map.getCenter()
      lastCamera = { center: [c.lng, c.lat], zoom: map.getZoom() }
    })

    if (!lastCamera && !propsRef.current.focus) fitTo(map, toGeoJSON(propsRef.current.items), false)
    return () => {
      clearTimeout(styleTimer)
      markerRef.current = null
      mapRef.current = null
      map.remove()
    }
  }, [])

  useEffect(() => {
    dataRef.current = toGeoJSON(items)
    const source = mapRef.current?.getSource(SOURCE) as GeoJSONSource | undefined
    source?.setData(dataRef.current)
  }, [items])

  useEffect(() => {
    const map = mapRef.current
    if (map && bricks && map.getLayer('gp-selected')) addBrickLayers(map, bricks, propsRef.current.showBricks, 'gp-selected')
  }, [bricks])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    setBrickVisibility(map, showBricks)
    if (!showBricks) popupRef.current?.remove()
  }, [showBricks])

  useEffect(() => {
    if (styleTheme.current === theme) return
    styleTheme.current = theme
    mapRef.current?.setStyle(MAP_STYLES[theme], { diff: false })
  }, [theme])

  useEffect(() => {
    const map = mapRef.current
    if (map?.getLayer('gp-selected')) map.setFilter('gp-selected', ['==', ['get', 'id'], selectedId ?? ''])
  }, [selectedId])

  useEffect(() => {
    const map = mapRef.current
    if (map) map.getCanvas().style.cursor = picking ? 'crosshair' : ''
    if (picking) popupRef.current?.remove()
  }, [picking])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (!draft || !isValidPosition(draft.latitude, draft.longitude)) {
      markerRef.current?.remove()
      markerRef.current = null
      return
    }
    if (markerRef.current) {
      markerRef.current.setLngLat([draft.longitude, draft.latitude])
      return
    }
    const marker = new maplibregl.Marker({ draggable: true, color: '#c98a00' })
      .setLngLat([draft.longitude, draft.latitude])
      .addTo(map)
    marker.on('dragend', () => {
      const p = marker.getLngLat().wrap()
      propsRef.current.onPick({ latitude: roundCoordinate(p.lat), longitude: roundCoordinate(p.lng) })
    })
    markerRef.current = marker
  }, [draft])

  useEffect(() => {
    const map = mapRef.current
    if (map && focus)
      map.easeTo({ center: [focus.longitude, focus.latitude], zoom: Math.max(map.getZoom(), FOCUS_ZOOM) })
  }, [focus])

  return (
    <div className="map-view">
      <div ref={container} className="map-canvas" />
      <button className="map-fit" onClick={() => mapRef.current && fitTo(mapRef.current, dataRef.current, true)}>
        Enquadrar resultados
      </button>
      {problem && <p className="map-problem notice warning" role="status">{problem}</p>}
    </div>
  )
}

export const MapView = memo(MapViewInner)
