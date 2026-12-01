import { useMemo } from 'react'
import type { Establishment } from '../../types/establishment'
import { filterOptions, type Filters, type Option } from '../../utils/filters'

interface Props {
  items: Establishment[]
  filters: Filters
  onChange: (f: Filters) => void
  showType?: boolean
  showLocation?: boolean
}

interface SelectProps {
  label: string
  value: string
  options: Option[]
  all: string
  onChange: (v: string) => void
}

function Select({ label, value, options, all, onChange }: SelectProps) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{all}</option>
        {/* Mantém visível um filtro cujo valor deixou de existir nos dados. */}
        {value && !options.some((o) => o.value === value) && <option value={value}>(sem registros)</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  )
}

export function FilterFields({ items, filters, onChange, showType, showLocation }: Props) {
  const o = useMemo(() => filterOptions(items, filters), [items, filters])
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch })
  return (
    <>
      <label className="field search">
        <span>Pesquisar</span>
        <input type="search" placeholder="Nome ou código" value={filters.query} onChange={(e) => set({ query: e.target.value })} />
      </label>
      {showType && (
        <Select label="Tipo" value={filters.type} all="Todos"
          options={[{ value: 'OWN', label: 'Lojas próprias' }, { value: 'COMPETITOR', label: 'Concorrentes' }]}
          onChange={(v) => set({ type: v as Filters['type'], brand: '', category: '' })} />
      )}
      <Select label="Estado" value={filters.state} options={o.states} all="Todos" onChange={(state) => set({ state, city: '' })} />
      <Select label="Município" value={filters.city} options={o.cities} all="Todos" onChange={(city) => set({ city })} />
      <Select label="Bandeira" value={filters.brand} options={o.brands} all="Todas" onChange={(brand) => set({ brand })} />
      <Select label="Categoria" value={filters.category} options={o.categories} all="Todas" onChange={(category) => set({ category })} />
      {showLocation && (
        <Select label="Localização" value={filters.location} all="Todas"
          options={[{ value: 'missing', label: 'Sem coordenadas' }, { value: 'located', label: 'Com coordenadas' }]}
          onChange={(v) => set({ location: v as Filters['location'] })} />
      )}
    </>
  )
}
