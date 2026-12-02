import type { EstablishmentData, Position } from '../../types/establishment'
import { isInOperatingArea, isValidPosition, roundCoordinate } from '../../utils/coordinates'
import { normalize } from '../../utils/text'
import { db } from '../storage/db'
import { getGeocodingSettings } from '../storage/settings'

type Address = Pick<EstablishmentData, 'address' | 'street' | 'number' | 'neighborhood' | 'city' | 'state' | 'zipCode'>

/** Serviço público do OpenStreetMap: no máximo 1 consulta/s, sem uso massivo. */
export const NOMINATIM_PUBLIC = 'https://nominatim.openstreetmap.org/search'
const MIN_INTERVAL_MS = 1200
const TIMEOUT_MS = 20_000
/** place_rank do Nominatim a partir do qual o resultado é rua ou mais preciso. */
const MIN_PLACE_RANK = 26

export class GeocodingDisabledError extends Error {
  constructor() {
    super('A geocodificação está desativada. Configure o serviço em Importações.')
  }
}

/** Exige via e município: com menos que isso o ponto cairia no centro da cidade. */
export const canGeocode = (a: Address) => Boolean(a.city && (a.street || a.address))

/** Apenas os dados de endereço são enviados; nunca nome, código ou bandeira. */
export function buildQuery(a: Address): Record<string, string> {
  if (a.street)
    return {
      street: [a.number, a.street].filter(Boolean).join(' '),
      city: a.city,
      ...(a.state && { state: a.state }),
      country: 'Brasil',
    }
  const parts = [a.address]
  for (const extra of [a.city, a.state])
    if (extra && !` ${normalize(a.address)} `.includes(` ${normalize(extra)} `)) parts.push(extra)
  return { q: [...parts, 'Brasil'].join(', ') }
}

// Fila única: todas as chamadas, de qualquer tela, respeitam o intervalo mínimo.
let queue: Promise<unknown> = Promise.resolve()
let lastRequest = 0

function schedule<T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  const run = queue.then(async () => {
    const wait = lastRequest + MIN_INTERVAL_MS - Date.now()
    if (wait > 0) await new Promise((r) => setTimeout(r, wait))
    signal?.throwIfAborted()
    lastRequest = Date.now()
    return task()
  })
  queue = run.catch(() => undefined)
  return run
}

interface NominatimResult {
  lat: string
  lon: string
  place_rank?: number
}

/** Localiza um endereço. Retorna null se não houver resultado preciso; lança erro em falhas do serviço. */
export async function geocode(address: Address, signal?: AbortSignal): Promise<Position | null> {
  const { endpoint } = await getGeocodingSettings()
  if (!endpoint) throw new GeocodingDisabledError()
  if (!canGeocode(address)) return null

  const url = new URL(endpoint)
  for (const [k, v] of Object.entries(buildQuery(address))) url.searchParams.set(k, v)
  url.searchParams.set('format', 'jsonv2')
  url.searchParams.set('countrycodes', 'br')
  url.searchParams.set('limit', '1')

  const key = url.toString()
  const cached = await db.geocodeCache.get(key)
  if (cached) return cached.position

  const results = await schedule(async () => {
    const timeout = AbortSignal.timeout(TIMEOUT_MS)
    const response = await fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout })
    if (response.status === 429 || response.status === 403)
      throw new Error('O serviço recusou a consulta (limite de uso atingido ou acesso bloqueado).')
    if (!response.ok) throw new Error(`O serviço de geocodificação respondeu com erro ${response.status}.`)
    const body: unknown = await response.json()
    if (!Array.isArray(body)) throw new Error('Resposta inesperada do serviço de geocodificação.')
    return body as NominatimResult[]
  }, signal)

  const best = results[0]
  const lat = Number(best?.lat)
  const lng = Number(best?.lon)
  const precise = best && (best.place_rank ?? 30) >= MIN_PLACE_RANK
  const position =
    precise && isValidPosition(lat, lng) && isInOperatingArea(lat, lng)
      ? { latitude: roundCoordinate(lat), longitude: roundCoordinate(lng) }
      : null
  await db.geocodeCache.put({ key, position })
  return position
}
