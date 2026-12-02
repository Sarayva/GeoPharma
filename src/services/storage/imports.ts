/**
 * Correção de importações já gravadas: mudar o tipo do que foi criado (loja própria <-> concorrente)
 * e desfazer (apagar o que foi criado). Registros só atualizados pela importação não mudam.
 */
import type { Establishment, EstablishmentType, ImportRecord } from '../../types/establishment'
import { codeKey } from '../../utils/establishment'
import { db } from './db'
import { touchLastChange } from './settings'

/** Registros anteriores à 1.4.0 não guardam a importação: criados nos 10 s antes dela (a gravação é imediata). */
const LEGACY_WINDOW_MS = 10_000

/**
 * Registros criados pela importação. Pelo campo importId; nas importações antigas, pelo horário
 * de criação (gravado no mesmo instante da importação) e pelo tipo original.
 */
export function recordsOfImport(meta: ImportRecord, all: Establishment[]): Establishment[] {
  if (meta.type === 'SALES') return []
  const tagged = all.filter((e) => e.importId === meta.id)
  if (tagged.length) return tagged
  const end = Date.parse(meta.importedAt)
  const type = meta.originalType ?? meta.type
  return all.filter((e) => {
    if (e.importId) return false
    const t = Date.parse(e.createdAt)
    return t <= end + 1000 && t >= end - LEGACY_WINDOW_MS && (e.type === type || e.type === meta.type)
  })
}

/** Registros editados depois da importação (a mudança de tipo e o desfazer também os atingem). */
export const editedAfter = (list: Establishment[]) => list.filter((e) => Date.parse(e.updatedAt) - Date.parse(e.createdAt) > 1000)

/** Muda o tipo de tudo o que a importação criou. Códigos repetidos entre lojas próprias impedem a troca. */
export function changeImportType(meta: ImportRecord, type: EstablishmentType): Promise<number> {
  return db.transaction('rw', db.establishments, db.imports, db.settings, async () => {
    const all = await db.establishments.toArray()
    const list = recordsOfImport(meta, all)
    if (!list.length) throw new Error('Não encontrei os registros desta importação. Eles podem ter sido excluídos.')
    if (type === 'OWN') {
      const ids = new Set(list.map((e) => e.id))
      const taken = new Map(all.filter((e) => e.type === 'OWN' && !ids.has(e.id) && codeKey(e.externalCode)).map((e) => [codeKey(e.externalCode), e.name]))
      const seen = new Set<string>()
      for (const e of list) {
        const k = codeKey(e.externalCode)
        if (!k) continue
        if (taken.has(k) || seen.has(k)) throw new Error(`O código ${e.externalCode} (${e.name}) já pertence a outra loja própria. Corrija antes de mudar o tipo.`)
        seen.add(k)
      }
    }
    const now = new Date().toISOString()
    await db.establishments.bulkPut(list.map((e) => ({ ...e, type, importId: meta.id, updatedAt: now })))
    await db.imports.put({ ...meta, type, originalType: meta.originalType ?? (meta.type as EstablishmentType) })
    await touchLastChange()
    return list.length
  })
}

/** Apaga o que a importação criou e marca a importação como desfeita no histórico. */
export function undoImport(meta: ImportRecord): Promise<number> {
  return db.transaction('rw', [db.establishments, db.imports, db.settings, db.sales], async () => {
    let removed: number
    if (meta.type === 'SALES') {
      removed = await db.sales.filter((r) => r.importedAt === meta.importedAt).delete()
    } else {
      const list = recordsOfImport(meta, await db.establishments.toArray())
      await db.establishments.bulkDelete(list.map((e) => e.id))
      removed = list.length
    }
    await db.imports.put({ ...meta, undoneAt: new Date().toISOString() })
    await touchLastChange()
    return removed
  })
}
