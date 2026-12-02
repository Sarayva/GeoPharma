import type { Position } from '../../types/establishment'

const EARTH_RADIUS_M = 6_371_008.8

/** Distância em metros entre dois pontos (fórmula de Haversine). */
export function distanceMeters(a: Position, b: Position): number {
  const rad = Math.PI / 180
  const dLat = (b.latitude - a.latitude) * rad
  const dLng = (b.longitude - a.longitude) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Ponto a `meters` de distância na direção `bearingDeg` (0 = norte). Usado para desenhar os raios. */
export function destination(p: Position, meters: number, bearingDeg: number): Position {
  const rad = Math.PI / 180
  const d = meters / EARTH_RADIUS_M
  const b = bearingDeg * rad
  const lat1 = p.latitude * rad
  const lng1 = p.longitude * rad
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(b))
  const lng2 = lng1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2))
  return { latitude: lat2 / rad, longitude: lng2 / rad }
}
