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

/** Chaves de controle da proteção dos dados. */
export const LAST_CHANGE_KEY = 'lastChangeAt'
export const LAST_BACKUP_KEY = 'lastBackupAt'
/** Nome usado até a 1.2.0; lido como alternativa. */
const LEGACY_LAST_CHANGE_KEY = 'lastChange'

/** Marca qualquer criação, edição, exclusão, importação ou restauração. Chamar dentro da transação. */
export const touchLastChange = () => db.settings.put({ key: LAST_CHANGE_KEY, value: new Date().toISOString() })

export async function getLastChange(): Promise<string | null> {
  const row = (await db.settings.get(LAST_CHANGE_KEY)) ?? (await db.settings.get(LEGACY_LAST_CHANGE_KEY))
  return (row?.value as string | undefined) ?? null
}

export async function getLastBackup(): Promise<string | null> {
  return ((await db.settings.get(LAST_BACKUP_KEY))?.value as string | undefined) ?? null
}

export const setLastBackup = (iso: string) => db.settings.put({ key: LAST_BACKUP_KEY, value: iso })

/** Backup com mais dias que isso gera alerta no Dashboard. */
export const BACKUP_MAX_AGE_DAYS = 7

export interface DataProtection {
  lastBackupAt: string | null
  lastChangeAt: string | null
  /** Motivo do alerta, ou null se o backup está em dia. */
  alert: string | null
}

/** Situação do backup: alerta se nunca houve, se há alterações depois dele ou se está antigo. */
export function backupStatus(lastBackupAt: string | null, lastChangeAt: string | null, hasData: boolean, now = Date.now()): DataProtection {
  let alert: string | null = null
  if (!lastBackupAt) alert = hasData ? 'Nenhum backup gerado ainda.' : null
  else if (lastChangeAt && Date.parse(lastChangeAt) > Date.parse(lastBackupAt)) alert = 'Há alterações depois do último backup.'
  else if (now - Date.parse(lastBackupAt) > BACKUP_MAX_AGE_DAYS * 86_400_000) alert = `O último backup tem mais de ${BACKUP_MAX_AGE_DAYS} dias.`
  return { lastBackupAt, lastChangeAt, alert }
}

/**
 * Pede ao navegador que não apague os dados por falta de espaço. Retorna a situação atual.
 * Chamado ao abrir o app e de novo após importar ou gerar backup.
 */
export async function requestPersistence(): Promise<boolean | null> {
  const storage = navigator.storage
  if (!storage?.persisted) return null
  try {
    if (await storage.persisted()) return true
    return (await storage.persist?.()) ?? false
  } catch {
    return false
  }
}

export async function isPersisted(): Promise<boolean | null> {
  try {
    return navigator.storage?.persisted ? await navigator.storage.persisted() : null
  } catch {
    return null
  }
}
