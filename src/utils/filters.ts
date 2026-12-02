import type { Establishment, EstablishmentType } from '../types/establishment'
import { isActive, isUnlocated, cityKey } from './establishment'
import { compareText, normalize } from './text'

export interface Filters {
  query: string
  type: EstablishmentType | ''
  state: string
  city: string
  brand: string
  category: string
  location: '' | 'missing' | 'located'
  /** Código do brick, OUTSIDE_BRICKS ou vazio. */
  brick: string
  /** 'yes': só registros com pendências. */
  pending: '' | 'yes'
  /** Situação: ativos (padrão), inativos ou '' para todos. */
  status: '' | 'active' | 'inactive'
}

export const OUTSIDE_BRICKS = 'fora'

export const EMPTY_FILTERS: Filters = {
  query: '', type: '', state: '', city: '', brand: '', category: '', location: '', brick: '', pending: '', status: 'active',
}

/** Brick do estabelecimento (derivado das coordenadas), quando os bricks estão carregados. */
export type BrickLookup = (e: Establishment) => { code: string } | null

/** Informações derivadas (calculadas fora do registro) usadas por alguns filtros. */
export interface FilterContext {
  brickOf?: BrickLookup
  issuesOf?: (e: Establishment) => readonly unknown[]
}

export function applyFilters(items: Establishment[], f: Filters, { brickOf, issuesOf }: FilterContext = {}): Establishment[] {
  const q = normalize(f.query)
  const rawQuery = f.query.trim().toLowerCase()
  // CNPJ é gravado só com dígitos: "00.477.061/0013" também encontra.
  const digitQuery = /\d{3}/.test(rawQuery) && /^[\d.\-/\s]+$/.test(rawQuery) ? rawQuery.replace(/\D/g, '') : ''
  const brickMatches = (e: Establishment) => {
    // Sem coordenadas não há brick: o registro fica fora de qualquer filtro de brick.
    if (!f.brick) return true
    if (isUnlocated(e) || !brickOf) return false
    const brick = brickOf(e)
    return f.brick === OUTSIDE_BRICKS ? brick === null : brick?.code === f.brick
  }
  return items.filter(
    (e) =>
      brickMatches(e) &&
      (!f.status || isActive(e) === (f.status === 'active')) &&
      (!f.type || e.type === f.type) &&
      (!f.state || normalize(e.state) === f.state) &&
      (!f.city || cityKey(e) === f.city) &&
      (!f.brand || normalize(e.brand) === f.brand) &&
      (!f.category || normalize(e.category) === f.category) &&
      (!f.location || isUnlocated(e) === (f.location === 'missing')) &&
      (!f.pending || (issuesOf?.(e).length ?? 0) > 0) &&
      (!rawQuery ||
        (q !== '' && normalize(e.name).includes(q)) ||
        e.externalCode.toLowerCase().includes(rawQuery) ||
        (digitQuery !== '' && e.externalCode.includes(digitQuery))),
  )
}

export interface Option {
  value: string
  label: string
}

function options(items: Establishment[], key: (e: Establishment) => string, label: (e: Establishment) => string): Option[] {
  const map = new Map<string, string>()
  for (const e of items) {
    const k = key(e)
    if (k && !map.has(k)) map.set(k, label(e))
  }
  return [...map].map(([value, l]) => ({ value, label: l })).sort((a, b) => compareText(a.label, b.label))
}

/** Opções existentes nos dados; municípios acompanham o estado escolhido. */
export function filterOptions(items: Establishment[], f: Filters) {
  const scope = f.type ? items.filter((e) => e.type === f.type) : items
  const inState = f.state ? scope.filter((e) => normalize(e.state) === f.state) : scope
  return {
    states: options(scope, (e) => normalize(e.state), (e) => e.state),
    cities: options(inState, cityKey, (e) => (e.state ? `${e.city} - ${e.state}` : e.city)),
    brands: options(scope, (e) => normalize(e.brand), (e) => e.brand),
    categories: options(scope, (e) => normalize(e.category), (e) => e.category),
  }
}
