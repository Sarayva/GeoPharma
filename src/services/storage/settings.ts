import type { GeocodingSettings } from '../../types/establishment'
import { db } from './db'

export const DEFAULT_GEOCODING: GeocodingSettings = { endpoint: '' }

export async function getGeocodingSettings(): Promise<GeocodingSettings> {
  const row = await db.settings.get('geocoding')
  return { ...DEFAULT_GEOCODING, ...(row?.value as Partial<GeocodingSettings> | undefined) }
}

export async function saveGeocodingSettings(value: GeocodingSettings): Promise<void> {
  if (value.endpoint) {
    const url = new URL(value.endpoint) // lança erro se for inválida
    if (!/^https?:$/.test(url.protocol)) throw new Error('Use um endereço http(s).')
  }
  await db.settings.put({ key: 'geocoding', value })
}

export async function getLastChange(): Promise<string | null> {
  return ((await db.settings.get('lastChange'))?.value as string | undefined) ?? null
}
