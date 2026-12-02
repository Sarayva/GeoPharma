import { EMPTY_DATA, TEXT_FIELDS } from '../../constants/establishment'
import type { Establishment, EstablishmentData, ImportRecord } from '../../types/establishment'
import { isValidPosition } from '../../utils/coordinates'
import { codeKey } from '../../utils/establishment'
import { db } from '../storage/db'
import { getLastBackup, requestPersistence, setLastBackup, touchLastChange } from '../storage/settings'
import { normalizeData } from '../validation/normalize'
import { download, timestamp } from './download'

export const BACKUP_VERSION = 1

export interface Backup {
  app: 'GeoPharma'
  version: number
  generatedAt: string
  establishments: Establishment[]
  imports: ImportRecord[]
}

/**
 * A configuração de geocodificação fica fora do backup de propósito: restaurar um arquivo
 * recebido de terceiros não pode mudar para onde os endereços são enviados.
 */
export async function exportBackup() {
  const backup: Backup = {
    app: 'GeoPharma',
    version: BACKUP_VERSION,
    generatedAt: new Date().toISOString(),
    establishments: await db.establishments.toArray(),
    imports: await db.imports.toArray(),
  }
  download(JSON.stringify(backup, null, 2), `geopharma_backup_${timestamp()}.json`, 'application/json')
  // O app sabe que o arquivo foi gerado, não onde ele foi guardado.
  await setLastBackup(backup.generatedAt)
  await requestPersistence()
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const isDate = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v))

function parseEstablishment(v: unknown, index: number): Establishment {
  const fail = (what: string): never => {
    throw new Error(`Backup inválido: registro ${index + 1} ${what}.`)
  }
  if (!isObject(v)) return fail('não é um objeto')
  if (typeof v.id !== 'string' || !v.id) return fail('sem identificador')
  if (typeof v.name !== 'string' || !v.name) return fail('sem nome')
  if (v.type !== 'OWN' && v.type !== 'COMPETITOR') return fail('com tipo desconhecido')
  if (!isDate(v.createdAt) || !isDate(v.updatedAt)) return fail('com data inválida')
  const data: EstablishmentData = { ...EMPTY_DATA, type: v.type }
  for (const f of TEXT_FIELDS) {
    const value = v[f] ?? ''
    if (typeof value !== 'string') return fail(`com campo "${f}" inválido`)
    data[f] = value
  }
  // Coordenadas fora da área de atuação também são restauradas (ficam com pendência).
  if (isValidPosition(v.latitude, v.longitude)) {
    const source = v.locationSource
    data.latitude = v.latitude as number
    data.longitude = v.longitude as number
    data.locationSource = source === 'GEOCODING' || source === 'MANUAL' || source === 'AUTO_CORRECTED' ? source : 'COORDINATES'
    data.locationConfirmedAt = isDate(v.locationConfirmedAt) ? v.locationConfirmedAt : null
  }
  // Backups antigos guardavam CNPJ e CEP formatados.
  // Backups anteriores à 1.3.0 não têm o campo: tudo ativo.
  return { ...normalizeData(data), active: v.active !== false, id: v.id, createdAt: v.createdAt, updatedAt: v.updatedAt }
}

function isImportRecord(v: unknown): v is ImportRecord {
  return isObject(v) && typeof v.id === 'string' && typeof v.fileName === 'string' && isDate(v.importedAt) &&
    typeof v.sheetName === 'string' && (v.type === 'OWN' || v.type === 'COMPETITOR') &&
    [v.created, v.updated, v.skipped].every((n) => typeof n === 'number')
}

/** Valida o arquivo inteiro antes de qualquer gravação. */
export function parseBackup(text: string): Backup {
  let raw: unknown
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('O arquivo não é um JSON válido.')
  }
  if (!isObject(raw) || raw.app !== 'GeoPharma' || !Array.isArray(raw.establishments))
    throw new Error('O arquivo não é um backup do GeoPharma.')
  if (raw.version !== BACKUP_VERSION) throw new Error(`Versão de backup não suportada: ${String(raw.version)}.`)
  const establishments = raw.establishments.map(parseEstablishment)
  if (new Set(establishments.map((e) => e.id)).size !== establishments.length)
    throw new Error('Backup inválido: há identificadores repetidos.')
  return {
    app: 'GeoPharma',
    version: BACKUP_VERSION,
    generatedAt: isDate(raw.generatedAt) ? raw.generatedAt : '',
    establishments,
    imports: Array.isArray(raw.imports) ? raw.imports.filter(isImportRecord) : [],
  }
}

export interface MergePlan {
  added: Establishment[]
  updated: Establishment[]
  /** Iguais ou mais recentes no navegador. */
  kept: number
  /** Mesmo código de uma loja própria diferente: não são importados. */
  conflicts: Establishment[]
}

export function planMerge(current: Establishment[], incoming: Establishment[]): MergePlan {
  const byId = new Map(current.map((e) => [e.id, e]))
  const codeOwner = new Map<string, string>()
  for (const e of current) if (e.type === 'OWN' && codeKey(e.externalCode)) codeOwner.set(codeKey(e.externalCode), e.id)
  const plan: MergePlan = { added: [], updated: [], kept: 0, conflicts: [] }
  for (const e of incoming) {
    const mine = byId.get(e.id)
    const owner = e.type === 'OWN' ? codeOwner.get(codeKey(e.externalCode)) : undefined
    if (mine && Date.parse(mine.updatedAt) >= Date.parse(e.updatedAt)) plan.kept++
    else if (owner && owner !== e.id) plan.conflicts.push(e)
    else {
      ;(mine ? plan.updated : plan.added).push(e)
      if (e.type === 'OWN' && codeKey(e.externalCode)) codeOwner.set(codeKey(e.externalCode), e.id)
    }
  }
  return plan
}

export function restoreBackup(backup: Backup, mode: 'merge' | 'replace'): Promise<void> {
  return db.transaction('rw', db.establishments, db.imports, db.settings, async () => {
    if (mode === 'replace') {
      await db.establishments.clear()
      await db.imports.clear()
      await db.establishments.bulkPut(backup.establishments)
    } else {
      const plan = planMerge(await db.establishments.toArray(), backup.establishments)
      await db.establishments.bulkPut([...plan.added, ...plan.updated])
    }
    await db.imports.bulkPut(backup.imports)
    // O arquivo restaurado é um backup: registra a data dele se for mais recente que a conhecida.
    // A restauração em si conta como alteração, então o alerta pede um backup novo.
    const known = await getLastBackup()
    if (backup.generatedAt && (!known || Date.parse(backup.generatedAt) > Date.parse(known))) await setLastBackup(backup.generatedAt)
    await touchLastChange()
  })
}
