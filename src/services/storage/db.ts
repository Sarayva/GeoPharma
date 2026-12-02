import Dexie, { type Table } from 'dexie'
import type { Establishment, ImportRecord, Position } from '../../types/establishment'
import { normalizeData } from '../validation/normalize'

export interface Setting {
  key: string
  value: unknown
}

/** Resultado memorizado da geocodificação; `position: null` = endereço não encontrado. */
export interface GeocodeCacheEntry {
  key: string
  position: Position | null
}

class GeoPharmaDB extends Dexie {
  establishments!: Table<Establishment, string>
  settings!: Table<Setting, string>
  imports!: Table<ImportRecord, string>
  geocodeCache!: Table<GeocodeCacheEntry, string>

  constructor() {
    super('geopharma')
    this.version(1).stores({
      establishments: 'id, type',
      settings: 'key',
      imports: 'id, importedAt',
      geocodeCache: 'key',
    })
    // v2: CNPJ e CEP passam a ser gravados só com dígitos; cidades com grafia oficial.
    this.version(2).upgrade((tx) =>
      tx.table('establishments').toCollection().modify((e: Establishment) => {
        Object.assign(e, normalizeData(e))
      }),
    )
  }
}

export const db = new GeoPharmaDB()
