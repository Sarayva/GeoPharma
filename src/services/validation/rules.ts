/**
 * Regras de validação de um estabelecimento. Funções puras: as pendências são sempre
 * calculadas a partir do registro e somem sozinhas quando o campo é corrigido.
 * Usadas pela importação, pelo formulário, pela lista de Lojas, pelos detalhes e pelo Dashboard.
 */
import { CEP_RANGES } from '../../constants/cepRanges'
import { IDENTICAL_COORDINATE_DECIMALS, OPERATING_AREA } from '../../constants/validation'
import type { Establishment, EstablishmentData } from '../../types/establishment'
import { isInOperatingArea, isValidPosition } from '../../utils/coordinates'
import { normalize } from '../../utils/text'
import { addressKey } from './address'

/**
 * ERROR: impede a importação (sem nome não há como identificar o registro).
 * BLOCKING: o registro é gravado, mas não aparece no mapa.
 * WARNING: gravado e visível no mapa.
 */
export type IssueLevel = 'ERROR' | 'BLOCKING' | 'WARNING'

export interface Issue {
  code: string
  level: IssueLevel
  message: string
  field?: keyof EstablishmentData
}

const LEVEL_ORDER: Record<IssueLevel, number> = { ERROR: 0, BLOCKING: 1, WARNING: 2 }
export const sortIssues = (list: Issue[]) => [...list].sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level])
export const worstLevel = (list: Issue[]): IssueLevel | null => sortIssues(list)[0]?.level ?? null

/** Dígitos verificadores do CNPJ (14 dígitos). */
export function isValidCnpj(digits: string): boolean {
  if (!/^\d{14}$/.test(digits) || /^(\d)\1{13}$/.test(digits)) return false
  const check = (base: string) => {
    let weight = base.length - 7
    let sum = 0
    for (const d of base) {
      sum += Number(d) * weight--
      if (weight < 2) weight = 9
    }
    const rest = sum % 11
    return rest < 2 ? 0 : 11 - rest
  }
  const d1 = check(digits.slice(0, 12))
  const d2 = check(digits.slice(0, 12) + d1)
  return digits.endsWith(`${d1}${d2}`)
}

function coordinateIssues(e: EstablishmentData): Issue[] {
  if (e.latitude === null || e.longitude === null || !isValidPosition(e.latitude, e.longitude))
    return [{ code: 'NO_COORDINATES', level: 'BLOCKING', message: 'Sem latitude/longitude', field: 'latitude' }]
  if (!isInOperatingArea(e.latitude, e.longitude)) {
    const swapped = isInOperatingArea(e.longitude, e.latitude)
    return [{
      code: 'OUTSIDE_AREA',
      level: 'BLOCKING',
      message: swapped ? 'Latitude e longitude parecem invertidas' : `Coordenada fora do ${OPERATING_AREA.name}`,
      field: 'latitude',
    }]
  }
  if (e.locationSource === 'AUTO_CORRECTED' && !e.locationConfirmedAt)
    return [{ code: 'COORDINATE_CORRECTED', level: 'WARNING', message: 'Coordenada corrigida automaticamente – conferir no mapa', field: 'latitude' }]
  return []
}

function cnpjIssues(code: string): Issue[] {
  if (!code) return [{ code: 'CNPJ_MISSING', level: 'WARNING', message: 'CNPJ ausente', field: 'externalCode' }]
  if (!/^\d+$/.test(code)) return [{ code: 'CNPJ_INVALID', level: 'WARNING', message: 'Código não é um CNPJ', field: 'externalCode' }]
  if (code.length !== 14) return [{ code: 'CNPJ_INVALID', level: 'WARNING', message: `CNPJ incompleto (${code.length} dígitos)`, field: 'externalCode' }]
  if (!isValidCnpj(code)) return [{ code: 'CNPJ_INVALID', level: 'WARNING', message: 'CNPJ com dígito verificador inválido', field: 'externalCode' }]
  return []
}

function zipIssues(zip: string, city: string): Issue[] {
  if (!zip) return [{ code: 'CEP_MISSING', level: 'WARNING', message: 'CEP ausente', field: 'zipCode' }]
  if (!/^\d{8}$/.test(zip)) return [{ code: 'CEP_INVALID', level: 'WARNING', message: 'CEP sem 8 dígitos', field: 'zipCode' }]
  const range = CEP_RANGES[normalize(city).toUpperCase()]
  const prefix = Number(zip.slice(0, 5))
  if (range && (prefix < range[0] || prefix > range[1]))
    return [{ code: 'CEP_OUT_OF_RANGE', level: 'WARNING', message: `CEP fora da faixa de ${city}`, field: 'zipCode' }]
  return []
}

/** Pendências do próprio registro. Espera dados já normalizados. */
export function recordIssues(e: EstablishmentData): Issue[] {
  const issues: Issue[] = []
  if (!e.name.trim()) issues.push({ code: 'NAME_MISSING', level: 'ERROR', message: 'Nome ausente', field: 'name' })
  issues.push(...coordinateIssues(e))
  issues.push(...cnpjIssues(e.externalCode))
  if (!e.city) issues.push({ code: 'CITY_MISSING', level: 'WARNING', message: 'Município ausente', field: 'city' })
  issues.push(...zipIssues(e.zipCode, e.city))
  if (!e.number.trim()) issues.push({ code: 'NUMBER_MISSING', level: 'WARNING', message: 'Número ausente', field: 'number' })
  return issues
}

export const coordinateKey = (lat: number, lng: number) =>
  `${lat.toFixed(IDENTICAL_COORDINATE_DECIMALS)},${lng.toFixed(IDENTICAL_COORDINATE_DECIMALS)}`

export const identicalCoordinateIssue = (other: string): Issue => ({
  code: 'IDENTICAL_COORDINATE',
  level: 'WARNING',
  message: `Coordenada idêntica a ${other} – provável cópia`,
  field: 'latitude',
})

/**
 * Pendências de toda a base: as do registro mais as que comparam registros entre si
 * (coordenada idêntica com endereço diferente).
 */
export function pendenciesOf(items: Establishment[]): Map<string, Issue[]> {
  const result = new Map<string, Issue[]>()
  const byCoordinate = new Map<string, Establishment[]>()
  for (const e of items) {
    result.set(e.id, recordIssues(e))
    if (e.latitude !== null && e.longitude !== null && isValidPosition(e.latitude, e.longitude)) {
      const k = coordinateKey(e.latitude, e.longitude)
      byCoordinate.set(k, [...(byCoordinate.get(k) ?? []), e])
    }
  }
  for (const group of byCoordinate.values()) {
    if (group.length < 2) continue
    for (const e of group) {
      const other = group.find((o) => o.id !== e.id && addressKey(o) !== addressKey(e))
      if (other) result.get(e.id)!.push(identicalCoordinateIssue(other.name))
    }
  }
  for (const [id, list] of result) result.set(id, sortIssues(list))
  return result
}
