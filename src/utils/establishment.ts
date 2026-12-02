import type { Establishment, EstablishmentData } from '../types/establishment'
import { normalizeCode } from '../services/validation/normalize'
import { getPosition } from './coordinates'
import { normalize } from './text'

type AddressParts = Pick<EstablishmentData, 'address' | 'street' | 'number' | 'neighborhood' | 'city' | 'state' | 'zipCode'>

/** Endereço para exibição: o completo, quando houver, ou a composição das partes. */
export function displayAddress(e: AddressParts): string {
  if (e.address) return e.address
  const line = [e.street, e.number].filter(Boolean).join(', ')
  return [line, e.neighborhood].filter(Boolean).join(' - ')
}

export const cityKey = (e: Pick<EstablishmentData, 'city' | 'state'>) =>
  e.city ? `${normalize(e.city)}|${normalize(e.state)}` : ''

/** Chave de comparação de código/CNPJ: "00.477.061/0013-88" = "00477061001388". */
export const codeKey = (code: string) => normalizeCode(code).toLowerCase()

/** Chave de possível duplicidade de concorrentes: nome + endereço + município. */
export const competitorKey = (e: AddressParts & { name: string }) =>
  [e.name, displayAddress(e), e.city].map(normalize).join('|')

export function countCities(items: Establishment[]): number {
  return new Set(items.map(cityKey).filter(Boolean)).size
}

export const isUnlocated = (e: Establishment) => getPosition(e) === null

/** Registros antigos sem o campo contam como ativos. */
export const isActive = (e: Pick<Establishment, 'active'>) => e.active !== false
