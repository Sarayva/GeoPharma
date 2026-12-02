import type { EstablishmentData } from '../../types/establishment'
import { normalize } from '../../utils/text'

/** Abreviações de tipo de logradouro tratadas como equivalentes ("Av." = "Avenida"). */
const STREET_TYPES: Record<string, string> = {
  av: 'avenida', avda: 'avenida', avenida: 'avenida',
  r: 'rua', rua: 'rua',
  pc: 'praca', pca: 'praca', praca: 'praca',
  al: 'alameda', alameda: 'alameda',
  rod: 'rodovia', rodovia: 'rodovia',
  est: 'estrada', estrada: 'estrada',
  tv: 'travessa', trav: 'travessa', travessa: 'travessa',
}

/** Logradouro comparável: sem acento, caixa ou pontuação, e com o tipo por extenso. */
export function normalizeStreet(street: string): string {
  const words = normalize(street).split(' ').filter(Boolean)
  if (words.length && STREET_TYPES[words[0]]) words[0] = STREET_TYPES[words[0]]
  return words.join(' ')
}

type AddressParts = Pick<EstablishmentData, 'address' | 'street' | 'number' | 'city'>

/**
 * Chave de endereço: logradouro + número + município, normalizados.
 * Vazia quando falta logradouro ou número (não dá para comparar).
 */
export function addressKey(e: AddressParts): string {
  const street = normalizeStreet(e.street || e.address)
  const number = e.number.replace(/\D/g, '')
  if (!street || !number) return ''
  return `${street}|${number}|${normalize(e.city)}`
}
