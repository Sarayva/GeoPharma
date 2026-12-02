/**
 * Normalização automática (não gera aviso): espaços, CNPJ, CEP, cidade, UF e coordenadas.
 * Funções puras, usadas pela importação, pelo formulário e pela conversão dos dados gravados.
 */
import { MUNICIPIOS_PR } from '../../constants/municipiosPR'
import { TEXT_FIELDS } from '../../constants/establishment'
import { OPERATING_AREA } from '../../constants/validation'
import type { EstablishmentData } from '../../types/establishment'
import { normalize } from '../../utils/text'

export const cleanText = (s: string) => s.replace(/\s+/g, ' ').trim()
export const digitsOf = (s: string) => s.replace(/\D/g, '')

/** CNPJ/CPF-like: só dígitos e pontuação. Outros códigos (ex.: "LJ-12") ficam como estão. */
const looksNumericCode = (s: string) => /^[\d.\-/\s]+$/.test(s) && /\d/.test(s)

/**
 * Código/CNPJ: guarda só os dígitos. Recupera zeros à esquerda perdidos pelo Excel
 * (12 ou 13 dígitos -> 14). Códigos alfanuméricos são mantidos.
 */
export function normalizeCode(code: string): string {
  const t = cleanText(code)
  if (!looksNumericCode(t)) return t
  const d = digitsOf(t)
  return d.length === 12 || d.length === 13 ? d.padStart(14, '0') : d
}

export function formatCnpj(code: string): string {
  return /^\d{14}$/.test(code)
    ? `${code.slice(0, 2)}.${code.slice(2, 5)}.${code.slice(5, 8)}/${code.slice(8, 12)}-${code.slice(12)}`
    : code
}

/** CEP: só dígitos; 7 dígitos vindos de célula numérica recuperam o zero à esquerda. */
export function normalizeZip(zip: string): string {
  const t = cleanText(zip)
  const d = digitsOf(t)
  return d.length === 7 && /^\d+$/.test(t) ? `0${d}` : d
}

export const formatZip = (zip: string) => (/^\d{8}$/.test(zip) ? `${zip.slice(0, 5)}-${zip.slice(5)}` : zip)

const CITY_BY_KEY = new Map(MUNICIPIOS_PR.map((name) => [normalize(name), name]))
const SMALL_WORDS = new Set(['de', 'da', 'do', 'das', 'dos', 'e'])

/** "PARANAVAI" -> "Paranavaí". Fora da lista do PR: primeira letra de cada palavra maiúscula. */
export function canonicalCity(city: string): string {
  const t = cleanText(city)
  if (!t) return ''
  const known = CITY_BY_KEY.get(normalize(t))
  if (known) return known
  return t
    .toLocaleLowerCase('pt-BR')
    .split(' ')
    .map((w, i) => (i > 0 && SMALL_WORDS.has(w) ? w : w.charAt(0).toLocaleUpperCase('pt-BR') + w.slice(1)))
    .join(' ')
}

const STATE_NAMES: Record<string, string> = {
  acre: 'AC', alagoas: 'AL', amazonas: 'AM', amapa: 'AP', bahia: 'BA', ceara: 'CE',
  'distrito federal': 'DF', 'espirito santo': 'ES', goias: 'GO', maranhao: 'MA',
  'minas gerais': 'MG', 'mato grosso do sul': 'MS', 'mato grosso': 'MT', para: 'PA',
  paraiba: 'PB', pernambuco: 'PE', piaui: 'PI', parana: 'PR', 'rio de janeiro': 'RJ',
  'rio grande do norte': 'RN', rondonia: 'RO', roraima: 'RR', 'rio grande do sul': 'RS',
  'santa catarina': 'SC', sergipe: 'SE', 'sao paulo': 'SP', tocantins: 'TO',
}

export const normalizeState = (s: string) => STATE_NAMES[normalize(s)] ?? cleanText(s).toUpperCase()

/** Aplica toda a normalização de texto a um registro (coordenadas não mudam aqui). */
export function normalizeData<T extends EstablishmentData>(data: T): T {
  const out = { ...data }
  for (const f of TEXT_FIELDS) out[f] = f === 'notes' ? data[f].trim() : cleanText(data[f] ?? '')
  out.externalCode = normalizeCode(out.externalCode)
  out.zipCode = normalizeZip(out.zipCode)
  out.city = canonicalCity(out.city)
  out.state = out.state ? normalizeState(out.state) : ''
  return out
}

/* ---------------- Coordenadas ---------------- */

export interface ParsedCoordinate {
  value: number | null
  /** Corrigida automaticamente (separador perdido ou sinal invertido). */
  corrected: boolean
}

const inRange = (v: number, axis: 'lat' | 'lng') =>
  axis === 'lat' ? v >= OPERATING_AREA.minLat && v <= OPERATING_AREA.maxLat : v >= OPERATING_AREA.minLng && v <= OPERATING_AREA.maxLng

/**
 * Lê latitude/longitude aceitando vírgula ou ponto. Corrige, quando o resultado cai na área
 * de atuação:
 * - separador decimal perdido ("-2345129546" -> -23.45129546), recolocado pelo texto para
 *   não perder precisão;
 * - sinal positivo ("23.41" -> -23.41).
 */
export function parseCoordinate(text: string, axis: 'lat' | 'lng'): ParsedCoordinate {
  const t = text.trim().replace(/\s/g, '')
  if (!t) return { value: null, corrected: false }
  const limit = axis === 'lat' ? 90 : 180
  const simple = /^[+-]?\d+([.,]\d+)?$/.test(t) ? Number(t.replace(',', '.')) : NaN

  if (Number.isFinite(simple) && Math.abs(simple) <= limit) {
    if (inRange(simple, axis) || !inRange(-simple, axis)) return { value: simple, corrected: false }
    return { value: -simple, corrected: true }
  }
  // Separador perdido: só dígitos (com sinal e, no máximo, separadores de milhar soltos).
  if (/^[+-]?[\d.,]+$/.test(t)) {
    const d = digitsOf(t)
    if (d.length > 2) {
      const fixed = -Number(`${d.slice(0, 2)}.${d.slice(2)}`)
      if (inRange(fixed, axis)) return { value: fixed, corrected: true }
    }
  }
  return { value: Number.isFinite(simple) ? simple : null, corrected: false }
}
