import { EMPTY_DATA, STATES, TEXT_FIELDS } from '../../constants/establishment'
import type { Establishment, EstablishmentData, EstablishmentType } from '../../types/establishment'
import { getPosition, isValidPosition } from '../../utils/coordinates'
import { buildEstablishment } from '../storage/establishments'
import { addressKey } from '../validation/address'
import { findDuplicates, type DuplicateKind, type RowAction } from '../validation/duplicates'
import { normalizeData, parseCoordinate } from '../validation/normalize'
import { coordinateKey, identicalCoordinateIssue, recordIssues, sortIssues, type Issue } from '../validation/rules'
import { normalize } from '../../utils/text'
import type { ColumnMapping, ImportField } from './columnMapping'
import type { SheetRow } from './workbookReader'

export type { RowAction } from '../validation/duplicates'

export interface ImportRow {
  rowNumber: number
  data: EstablishmentData
  issues: Issue[]
  /** Registro já cadastrado que corresponde a esta linha. */
  match: Establishment | null
  duplicate: DuplicateKind | null
  /** Ações permitidas; a primeira é a padrão. */
  actions: RowAction[]
  /** Texto da coluna de pendências da planilha (acrescentado às observações ao gravar). */
  sheetNote: string
}

/** Converte a linha no formato interno, já normalizado, com as pendências só da leitura. */
function readRow(row: SheetRow, mapping: ColumnMapping, type: EstablishmentType) {
  const cell = (f: ImportField) => (mapping[f] === undefined ? '' : (row.cells[mapping[f]] ?? '').trim())
  const raw: EstablishmentData = { ...EMPTY_DATA, type }
  for (const f of TEXT_FIELDS) raw[f] = cell(f)
  const data = normalizeData(raw)
  const sheetNote = cell('sheetNotes').replace(/\s+/g, ' ')
  const issues: Issue[] = []
  if (data.state && !STATES.includes(data.state))
    issues.push({ code: 'STATE_UNKNOWN', level: 'WARNING', message: `UF não reconhecida: ${data.state}`, field: 'state' })

  const [latText, lngText] = [cell('latitude'), cell('longitude')]
  const lat = parseCoordinate(latText, 'lat')
  const lng = parseCoordinate(lngText, 'lng')
  if (lat.value !== null && lng.value !== null && isValidPosition(lat.value, lng.value)) {
    data.latitude = lat.value
    data.longitude = lng.value
    data.locationSource = lat.corrected || lng.corrected ? 'AUTO_CORRECTED' : 'COORDINATES'
  } else if (latText || lngText) {
    issues.push({ code: 'COORDINATE_FORMAT', level: 'BLOCKING', message: `Coordenada em formato incorreto (${latText || '—'}; ${lngText || '—'})`, field: 'latitude' })
  }
  // A mensagem de formato já explica a falta de coordenadas.
  // Pendências calculadas como o registro ficará depois de gravado (com o texto da planilha).
  const own = recordIssues(applySheetNote(data, sheetNote)).filter((i) => !(i.code === 'NO_COORDINATES' && issues.some((x) => x.code === 'COORDINATE_FORMAT')))
  return { data, sheetNote, issues: [...issues, ...own] }
}

/** Valida todas as linhas contra a própria planilha e contra os registros já cadastrados. */
export function validateRows(
  rows: SheetRow[], mapping: ColumnMapping, type: EstablishmentType, existing: Establishment[],
): ImportRow[] {
  const read = rows.map((row) => ({ rowNumber: row.rowNumber, ...readRow(row, mapping, type) }))
  const eligible = (issues: Issue[]) => !issues.some((i) => i.level === 'ERROR')
  const duplicates = findDuplicates(read.map((r) => ({ rowNumber: r.rowNumber, data: r.data, eligible: eligible(r.issues) })), existing, type)

  // Coordenada idêntica (5 casas) a outro registro com endereço diferente.
  const coordinates = new Map<string, { label: string; address: string }>()
  for (const e of existing)
    if (e.latitude !== null && e.longitude !== null && isValidPosition(e.latitude, e.longitude))
      coordinates.set(coordinateKey(e.latitude, e.longitude), { label: `${e.name} (já cadastrado)`, address: addressKey(e) })

  return read.map((r, i) => {
    const issues = [...r.issues]
    const { data } = r
    if (data.latitude !== null && data.longitude !== null) {
      const key = coordinateKey(data.latitude, data.longitude)
      const other = coordinates.get(key)
      if (other && other.address !== addressKey(data)) issues.push(identicalCoordinateIssue(other.label))
      if (!other) coordinates.set(key, { label: `${data.name} (linha ${r.rowNumber})`, address: addressKey(data) })
    }
    const dup = duplicates[i]
    if (dup) issues.push({ code: dup.kind === 'strong' ? 'DUPLICATE' : 'POSSIBLE_DUPLICATE', level: 'WARNING', message: dup.message })
    if (dup?.match && dup.match.active === false)
      issues.push({ code: 'INACTIVE_MATCH', level: 'WARNING', message: 'Corresponde a um registro inativo (continuará inativo)' })
    return {
      rowNumber: r.rowNumber,
      data,
      issues: sortIssues(issues),
      match: dup?.match ?? null,
      duplicate: dup?.kind ?? null,
      actions: !eligible(issues) ? ['skip'] : (dup?.actions ?? ['create', 'skip']),
      sheetNote: r.sheetNote,
    }
  })
}

/**
 * Combina a linha com o registro existente. Células vazias não apagam dados, e coordenadas
 * que já aparecem no mapa só são trocadas com autorização.
 */
export function mergeRecord(current: Establishment, data: EstablishmentData, replaceCoordinates: boolean): Establishment {
  const merged = { ...current, updatedAt: new Date().toISOString() }
  for (const f of TEXT_FIELDS) if (data[f] && f !== 'notes') merged[f] = data[f]
  // Observações se acumulam: o texto novo é acrescentado, sem apagar nem repetir.
  if (data.notes && !normalize(current.notes).includes(normalize(data.notes)))
    merged.notes = [current.notes, data.notes].filter(Boolean).join('\n')
  const incoming = data.latitude !== null && data.longitude !== null && isValidPosition(data.latitude, data.longitude)
  if (incoming && (replaceCoordinates || !getPosition(current))) {
    merged.latitude = data.latitude
    merged.longitude = data.longitude
    merged.locationSource = data.locationSource
    merged.locationConfirmedAt = null
  }
  return merged
}

const CORRECTED_NOTE = 'coordenada corrigida automaticamente'

/** Prefixo dos textos acrescentados pela importação: "[Importação dd/mm/aaaa] ". */
export const importNotePrefix = (date: Date) => `[Importação ${date.toLocaleDateString('pt-BR')}] `

/**
 * Acrescenta o texto da planilha às observações (sem apagar e sem repetir o mesmo texto,
 * qualquer que seja a data do prefixo). Se o texto avisar de coordenada corrigida, marca o
 * registro como AUTO_CORRECTED enquanto a posição não tiver sido conferida.
 */
export function applySheetNote<T extends EstablishmentData>(e: T, note: string, date = new Date()): T {
  if (!note) return e
  const out = { ...e }
  if (!normalize(e.notes).includes(normalize(note)))
    out.notes = [e.notes, importNotePrefix(date) + note].filter(Boolean).join('\n')
  const hasPosition = e.latitude !== null && e.longitude !== null && isValidPosition(e.latitude, e.longitude)
  if (normalize(note).includes(CORRECTED_NOTE) && hasPosition && !e.locationConfirmedAt) out.locationSource = 'AUTO_CORRECTED'
  return out
}

export function buildImport(rows: ImportRow[], actionOf: (r: ImportRow) => RowAction, replaceCoordinates: boolean, importId?: string) {
  const records: Establishment[] = []
  let created = 0
  let updated = 0
  let skipped = 0
  for (const row of rows) {
    const action = actionOf(row)
    if (action === 'create') {
      const record = buildEstablishment(applySheetNote(row.data, row.sheetNote))
      records.push(importId ? { ...record, importId } : record)
      created++
    } else if (action === 'update' && row.match) {
      records.push(applySheetNote(mergeRecord(row.match, row.data, replaceCoordinates), row.sheetNote))
      updated++
    } else skipped++
  }
  return { records, created, updated, skipped }
}
