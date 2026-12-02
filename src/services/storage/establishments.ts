import type { Establishment, EstablishmentData, ImportRecord, Position } from '../../types/establishment'
import { isValidPosition } from '../../utils/coordinates'
import { codeKey } from '../../utils/establishment'
import { db } from './db'
import { touchLastChange } from './settings'

/** crypto.randomUUID só existe em HTTPS/localhost; servidores internos podem usar HTTP. */
export function newId(): string {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

const touch = touchLastChange

export function buildEstablishment(data: EstablishmentData): Establishment {
  const now = new Date().toISOString()
  return { ...data, active: true, id: newId(), createdAt: now, updatedAt: now }
}

async function assertUniqueCode(code: string, ignoreId?: string) {
  const key = codeKey(code)
  if (!key) return
  const clash = await db.establishments
    .where('type').equals('OWN')
    .filter((e) => e.id !== ignoreId && codeKey(e.externalCode) === key)
    .first()
  if (clash) throw new Error(`O código ${code} já pertence à loja "${clash.name}".`)
}

export function createEstablishment(data: EstablishmentData): Promise<Establishment> {
  return db.transaction('rw', db.establishments, db.settings, async () => {
    if (data.type === 'OWN') await assertUniqueCode(data.externalCode)
    const record = buildEstablishment(data)
    await db.establishments.add(record)
    await touch()
    return record
  })
}

export function updateEstablishment(id: string, changes: Partial<EstablishmentData>): Promise<void> {
  return db.transaction('rw', db.establishments, db.settings, async () => {
    const current = await db.establishments.get(id)
    if (!current) throw new Error('O registro não existe mais.')
    if (current.type === 'OWN' && changes.externalCode !== undefined)
      await assertUniqueCode(changes.externalCode, id)
    await db.establishments.put({ ...current, ...changes, updatedAt: new Date().toISOString() })
    await touch()
  })
}

/** Inativa ou reativa sem apagar o registro. */
export function setActive(id: string, active: boolean): Promise<void> {
  return db.transaction('rw', db.establishments, db.settings, async () => {
    const current = await db.establishments.get(id)
    if (!current) throw new Error('O registro não existe mais.')
    await db.establishments.put({ ...current, active, updatedAt: new Date().toISOString() })
    await touch()
  })
}

export function deleteEstablishment(id: string): Promise<void> {
  return db.transaction('rw', db.establishments, db.settings, async () => {
    await db.establishments.delete(id)
    await touch()
  })
}

/** Grava a posição geocodificada apenas se o registro continuar sem nenhuma coordenada. */
export function setGeocodedPosition(id: string, position: Position): Promise<boolean> {
  return db.transaction('rw', db.establishments, db.settings, async () => {
    const current = await db.establishments.get(id)
    if (!current || isValidPosition(current.latitude, current.longitude)) return false
    await db.establishments.put({
      ...current, ...position, locationSource: 'GEOCODING', locationConfirmedAt: null, updatedAt: new Date().toISOString(),
    })
    await touch()
    return true
  })
}

/** Grava uma importação inteira em uma única transação: ou tudo, ou nada. */
export function saveImport(records: Establishment[], meta: ImportRecord): Promise<void> {
  return db.transaction('rw', db.establishments, db.settings, db.imports, async () => {
    await db.establishments.bulkPut(records)
    await db.imports.add(meta)
    await touch()
  })
}
