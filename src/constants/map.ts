/** Mapa base (OpenFreeMap). Troque aqui para usar um servidor de mapas interno. */
export const MAP_STYLES = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
}
export const MAP_FONT = ['Noto Sans Bold']
export const DEFAULT_CENTER: [number, number] = [-47.5, -22.6]
export const DEFAULT_ZOOM = 5.6
export const CLUSTER_RADIUS = 46
export const CLUSTER_MAX_ZOOM = 13
export const FOCUS_ZOOM = 15.5

/** Identidade visual dos tipos; espelhada em --own / --competitor no CSS. */
export const TYPE_COLOR = { OWN: '#0b7a66', COMPETITOR: '#d9580d' }
