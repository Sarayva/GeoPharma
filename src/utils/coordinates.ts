import { OPERATING_AREA } from '../constants/validation'
import type { Position } from '../types/establishment'

export function isValidPosition(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' && typeof lng === 'number' &&
    Number.isFinite(lat) && Number.isFinite(lng) &&
    Math.abs(lat) <= 90 && Math.abs(lng) <= 180 &&
    // 0,0 é o valor típico de "não preenchido".
    !(lat === 0 && lng === 0)
  )
}

/** Dentro da área de atuação (retângulo do Paraná, em constants/validation.ts). */
export const isInOperatingArea = (lat: number, lng: number) =>
  lat >= OPERATING_AREA.minLat && lat <= OPERATING_AREA.maxLat &&
  lng >= OPERATING_AREA.minLng && lng <= OPERATING_AREA.maxLng

/**
 * Posição para o mapa. Coordenadas fora da área de atuação continuam gravadas (para correção),
 * mas não são plotadas: contam como "sem localização".
 */
export function getPosition(e: { latitude: number | null; longitude: number | null }): Position | null {
  return isValidPosition(e.latitude, e.longitude) && isInOperatingArea(e.latitude as number, e.longitude as number)
    ? { latitude: e.latitude as number, longitude: e.longitude as number }
    : null
}

/** Aceita "-23.55" e "-23,55". Qualquer outro formato retorna null. */
export function parseCoordinate(text: string): number | null {
  const t = text.trim()
  return /^[+-]?\d{1,3}([.,]\d+)?$/.test(t) ? Number(t.replace(',', '.')) : null
}

export const roundCoordinate = (n: number) => Math.round(n * 1e6) / 1e6

export const formatPosition = (p: Position) => `${p.latitude.toFixed(6)}, ${p.longitude.toFixed(6)}`

export type CoordinateCheck =
  | { kind: 'empty' }
  | { kind: 'ok'; position: Position }
  | { kind: 'invalid'; message: string }

/**
 * Formato de um par digitado no formulário. A área de atuação não é exigida aqui: fora dela o
 * registro é salvo com pendência bloqueante, igual à importação.
 */
export function checkCoordinates(latText: string, lngText: string): CoordinateCheck {
  if (!latText.trim() && !lngText.trim()) return { kind: 'empty' }
  if (!latText.trim() || !lngText.trim())
    return { kind: 'invalid', message: 'Latitude e longitude precisam ser informadas juntas' }
  const lat = parseCoordinate(latText)
  const lng = parseCoordinate(lngText)
  if (lat === null || lng === null)
    return { kind: 'invalid', message: 'Coordenadas em formato incorreto' }
  if (!isValidPosition(lat, lng)) return { kind: 'invalid', message: 'Coordenadas inválidas' }
  return { kind: 'ok', position: { latitude: lat, longitude: lng } }
}
