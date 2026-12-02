import Dexie, { type Table } from 'dexie'
import type { Establishment, ImportRecord, Position } from '../../types/establishment'
import type { SalesRecord } from '../../types/sales'
import { migrateV2, migrateV3 } from './migrations'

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
  sales!: Table<SalesRecord, [string, string]>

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
      tx.table('establishments').toCollection().modify((e: Establishment) => migrateV2(e)),
    )
    // v3: inativar em vez de excluir.
    this.version(3).upgrade((tx) =>
      tx.table('establishments').toCollection().modify((e: Establishment) => migrateV3(e)),
    )
    // v4: vendas por filial e mês (V2 - inteligência comercial).
    this.version(4).stores({ sales: '[branch+month], month' })
  }
}

export const db = new GeoPharmaDB()
