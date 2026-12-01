import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'

// O MapLibre 6 distribui o worker como módulo separado; o Vite o empacota e fornece a URL.
maplibregl.setWorkerUrl(workerUrl)

export default maplibregl
export type { GeoJSONSource, StyleSpecification } from 'maplibre-gl'
