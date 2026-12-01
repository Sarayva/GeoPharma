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

export function getPosition(e: { latitude: number | null; longitude: number | null }): Position | null {
  return isValidPosition(e.latitude, e.longitude)
    ? { latitude: e.latitude as number, longitude: e.longitude as number }
    : null
}

/** Retângulo aproximado do território brasileiro. */
export const isInBrazil = (lat: number, lng: number) =>
  lat >= -34 && lat <= 5.5 && lng >= -74.1 && lng <= -28.5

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

/** Valida um par de coordenadas digitado ou lido de planilha. */
export function checkCoordinates(latText: string, lngText: string): CoordinateCheck {
  if (!latText.trim() && !lngText.trim()) return { kind: 'empty' }
  if (!latText.trim() || !lngText.trim())
    return { kind: 'invalid', message: 'Latitude e longitude precisam ser informadas juntas' }
  const lat = parseCoordinate(latText)
  const lng = parseCoordinate(lngText)
  if (lat === null || lng === null)
    return { kind: 'invalid', message: 'Coordenadas em formato incorreto' }
  if (!isValidPosition(lat, lng)) return { kind: 'invalid', message: 'Coordenadas inválidas' }
  if (!isInBrazil(lat, lng))
    return {
      kind: 'invalid',
      message: isInBrazil(lng, lat)
        ? 'Latitude e longitude parecem invertidas'
        : 'Coordenadas fora do Brasil',
    }
  return { kind: 'ok', position: { latitude: lat, longitude: lng } }
}
