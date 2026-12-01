import { EMPTY_DATA, STATES, TEXT_FIELDS } from '../../constants/establishment'
import type { Establishment, EstablishmentData, EstablishmentType } from '../../types/establishment'
import { checkCoordinates, getPosition } from '../../utils/coordinates'
import { codeKey, competitorKey } from '../../utils/establishment'
import { normalize } from '../../utils/text'
import { buildEstablishment } from '../storage/establishments'
import type { ColumnMapping, ImportField } from './columnMapping'
import type { SheetRow } from './workbookReader'

export type RowAction = 'create' | 'update' | 'skip'

export interface Issue {
  level: 'error' | 'warning'
  message: string
}

export interface ImportRow {
  rowNumber: number
  data: EstablishmentData
  issues: Issue[]
  /** Registro já cadastrado que corresponde a esta linha. */
  match: Establishment | null
  duplicate: boolean
  /** Ações permitidas; a primeira é a padrão. */
  actions: RowAction[]
}

const STATE_NAMES: Record<string, string> = {
  acre: 'AC', alagoas: 'AL', amazonas: 'AM', amapa: 'AP', bahia: 'BA', ceara: 'CE',
  'distrito federal': 'DF', 'espirito santo': 'ES', goias: 'GO', maranhao: 'MA',
  'minas gerais': 'MG', 'mato grosso do sul': 'MS', 'mato grosso': 'MT', para: 'PA',
  paraiba: 'PB', pernambuco: 'PE', piaui: 'PI', parana: 'PR', 'rio de janeiro': 'RJ',
  'rio grande do norte': 'RN', rondonia: 'RO', roraima: 'RR', 'rio grande do sul': 'RS',
  'santa catarina': 'SC', sergipe: 'SE', 'sao paulo': 'SP', tocantins: 'TO',
}

export const normalizeState = (s: string) => STATE_NAMES[normalize(s)] ?? s.trim().toUpperCase()

/** Formata o CEP e recupera o zero à esquerda perdido quando o Excel o trata como número. */
function normalizeZip(zip: string): { value: string; valid: boolean } {
  const t = zip.trim()
  if (!t) return { value: '', valid: true }
  const digits = t.replace(/\D/g, '')
  const full = digits.length === 7 && /^\d+$/.test(t) ? `0${digits}` : digits
  return full.length === 8 && /^[\d.\-\s]+$/.test(t)
    ? { value: `${full.slice(0, 5)}-${full.slice(5)}`, valid: true }
    : { value: t, valid: false }
}

function readRow(row: SheetRow, mapping: ColumnMapping, type: EstablishmentType) {
  const cell = (f: ImportField) => (mapping[f] === undefined ? '' : (row.cells[mapping[f]] ?? '').trim())
  const data: EstablishmentData = { ...EMPTY_DATA, type }
  const issues: Issue[] = []
  for (const f of TEXT_FIELDS) data[f] = cell(f)

  if (data.state) {
    data.state = normalizeState(data.state)
    if (!STATES.includes(data.state)) issues.push({ level: 'warning', message: `UF não reconhecida: ${data.state}` })
  }
  const zip = normalizeZip(data.zipCode)
  data.zipCode = zip.value
  if (!zip.valid) issues.push({ level: 'warning', message: 'CEP em formato incorreto' })

  const coords = checkCoordinates(cell('latitude'), cell('longitude'))
  if (coords.kind === 'ok') {
    Object.assign(data, coords.position)
    data.locationSource = 'COORDINATES'
  } else if (coords.kind === 'invalid') {
    issues.push({ level: 'warning', message: `${coords.message} (será importado sem localização)` })
  }
  if (!data.name) issues.push({ level: 'error', message: 'Nome ausente' })
  if (!data.city) issues.push({ level: 'warning', message: 'Município ausente' })
  if (coords.kind === 'empty') issues.push({ level: 'warning', message: 'Sem coordenadas' })
  return { data, issues }
}

/** Valida todas as linhas contra a própria planilha e contra os registros já cadastrados. */
export function validateRows(
  rows: SheetRow[], mapping: ColumnMapping, type: EstablishmentType, existing: Establishment[],
): ImportRow[] {
  const byCode = new Map<string, Establishment>()
  const byIdentity = new Map<string, Establishment>()
  for (const e of existing) {
    if (e.type !== type) continue
    if (codeKey(e.externalCode)) byCode.set(codeKey(e.externalCode), e)
    byIdentity.set(competitorKey(e), e)
  }
  const seenCodes = new Map<string, number>()
  const seenIdentity = new Map<string, number>()
  const claimed = new Set<string>()

  return rows.map((row) => {
    const { data, issues } = readRow(row, mapping, type)
    const base = { rowNumber: row.rowNumber, data, issues }
    if (issues.some((i) => i.level === 'error'))
      return { ...base, match: null, duplicate: false, actions: ['skip'] }

    const code = codeKey(data.externalCode)
    const identity = competitorKey(data)
    const repeatedCode = type === 'OWN' && code ? seenCodes.get(code) : undefined
    const repeatedIdentity = seenIdentity.get(identity)
    if (code && !seenCodes.has(code)) seenCodes.set(code, row.rowNumber)
    if (repeatedIdentity === undefined) seenIdentity.set(identity, row.rowNumber)

    if (repeatedCode !== undefined) {
      issues.push({ level: 'error', message: `Código duplicado na planilha (linha ${repeatedCode})` })
      return { ...base, match: null, duplicate: true, actions: ['skip'] }
    }

    const codeMatch = type === 'OWN' && code ? byCode.get(code) : undefined
    let identityMatch = byIdentity.get(identity)
    // Códigos diferentes identificam lojas próprias diferentes.
    if (type === 'OWN' && identityMatch && code && codeKey(identityMatch.externalCode)) identityMatch = undefined
    let match = codeMatch ?? identityMatch ?? null
    if (match && claimed.has(match.id)) match = null
    if (match) {
      claimed.add(match.id)
      issues.push({
        level: 'warning',
        message: codeMatch ? `Código já cadastrado: ${match.name}` : `Possível duplicidade com: ${match.name}`,
      })
      const actions: RowAction[] = codeMatch ? ['skip', 'update'] : ['skip', 'update', 'create']
      return { ...base, match, duplicate: true, actions }
    }
    const sameIdentity = repeatedIdentity !== undefined && !(type === 'OWN' && code)
    if (sameIdentity) {
      issues.push({ level: 'warning', message: `Possível duplicidade com a linha ${repeatedIdentity}` })
      return { ...base, match: null, duplicate: true, actions: ['skip', 'create'] }
    }
    return { ...base, match: null, duplicate: false, actions: ['create', 'skip'] }
  })
}

/**
 * Combina a linha com o registro existente. Células vazias não apagam dados, e coordenadas
 * válidas só são trocadas com autorização.
 */
export function mergeRecord(current: Establishment, data: EstablishmentData, replaceCoordinates: boolean): Establishment {
  const merged = { ...current, updatedAt: new Date().toISOString() }
  for (const f of TEXT_FIELDS) if (data[f]) merged[f] = data[f]
  if (getPosition(data) && (replaceCoordinates || !getPosition(current))) {
    merged.latitude = data.latitude
    merged.longitude = data.longitude
    merged.locationSource = data.locationSource
  }
  return merged
}

export function buildImport(rows: ImportRow[], actionOf: (r: ImportRow) => RowAction, replaceCoordinates: boolean) {
  const records: Establishment[] = []
  let created = 0
  let updated = 0
  let skipped = 0
  for (const row of rows) {
    const action = actionOf(row)
    if (action === 'create') {
      records.push(buildEstablishment(row.data))
      created++
    } else if (action === 'update' && row.match) {
      records.push(mergeRecord(row.match, row.data, replaceCoordinates))
      updated++
    } else skipped++
  }
  return { records, created, updated, skipped }
}
