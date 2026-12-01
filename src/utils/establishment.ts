import type { Establishment, EstablishmentData } from '../types/establishment'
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

export const codeKey = (code: string) => code.trim().toLowerCase()

/** Chave de possível duplicidade de concorrentes: nome + endereço + município. */
export const competitorKey = (e: AddressParts & { name: string }) =>
  [e.name, displayAddress(e), e.city].map(normalize).join('|')

export function countCities(items: Establishment[]): number {
  return new Set(items.map(cityKey).filter(Boolean)).size
}

export const isUnlocated = (e: Establishment) => getPosition(e) === null
