import { useCallback, useEffect, useMemo, useState } from 'react'
import { Icon } from '../../components/Common/Icon'
import { NewCompetitor } from '../../components/Competitor/NewCompetitor'
import { FilterFields } from '../../components/Filters/FilterFields'
import { LayerControl, type LayerVisibility } from '../../components/Map/LayerControl'
import { MapView } from '../../components/Map/MapView'
import { DeleteDialog } from '../../components/Store/DeleteDialog'
import { EstablishmentDetails } from '../../components/Store/EstablishmentDetails'
import { EstablishmentForm } from '../../components/Store/EstablishmentForm'
import { useBrands } from '../../hooks/useBrands'
import type { Theme } from '../../hooks/useTheme'
import { updateEstablishment } from '../../services/storage/establishments'
import type { Establishment, Position } from '../../types/establishment'
import { formatPosition, getPosition } from '../../utils/coordinates'
import { applyFilters, EMPTY_FILTERS, type Filters } from '../../utils/filters'
import { errorMessage } from '../../utils/text'

interface Props {
  items: Establishment[]
  theme: Theme
  filters: Filters
  onFilters: (f: Filters) => void
  params: URLSearchParams
}

/** view: consulta · place: ajuste de posição · add: novo concorrente · edit: edição completa */
type Mode = 'view' | 'place' | 'add' | 'edit'

export default function MapPage({ items, theme, filters, onFilters, params }: Props) {
  const [layers, setLayers] = useState<LayerVisibility>({ OWN: true, COMPETITOR: true })
  const [panelOpen, setPanelOpen] = useState(() => innerWidth > 800)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>('view')
  const [draft, setDraft] = useState<Position | null>(null)
  // Última posição vinda do mapa; diferente de `draft`, não muda com a digitação no formulário.
  const [picked, setPicked] = useState<Position | null>(null)
  const [focus, setFocus] = useState<Position | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  const brands = useBrands(items)
  const filtered = useMemo(() => applyFilters(items, filters), [items, filters])
  const visible = useMemo(() => filtered.filter((e) => layers[e.type]), [filtered, layers])
  const selected = items.find((e) => e.id === selectedId) ?? null

  const reset = useCallback((next: Mode = 'view', position: Position | null = null) => {
    setMode(next)
    setDraft(position)
    setPicked(null)
    setError('')
  }, [])

  // Abertura vinda de outra tela: #/mapa?id=…&posicionar
  useEffect(() => {
    const id = params.get('id')
    const target = id ? items.find((e) => e.id === id) : undefined
    if (!target) return
    const position = getPosition(target)
    setSelectedId(target.id)
    setFocus(position)
    reset(params.has('posicionar') ? 'place' : 'view', params.has('posicionar') ? position : null)
    // Só quando o link muda; alterações nos dados não devem reposicionar o mapa.
    // Remove os parâmetros para que o mesmo link possa ser reaberto.
    history.replaceState(null, '', '#/mapa')
  }, [params]) // eslint-disable-line react-hooks/exhaustive-deps

  const onSelect = useCallback((id: string | null) => {
    setSelectedId(id)
    setError('')
  }, [])
  const onPick = useCallback((p: Position) => {
    setDraft(p)
    setPicked(p)
  }, [])

  const savePosition = async () => {
    if (!selected || !draft) return
    try {
      await updateEstablishment(selected.id, { ...draft, locationSource: 'MANUAL' })
      reset()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  let side = null
  if (mode === 'add')
    side = draft || picked ? (
      <NewCompetitor items={items} brands={brands} position={picked ?? draft!} onPosition={setDraft}
        onSaved={(id) => { reset(); setSelectedId(id) }} onCancel={() => reset()} />
    ) : (
      <>
        <h2>Novo concorrente</h2>
        <p>Clique no mapa na posição do estabelecimento.</p>
        <div className="actions end"><button onClick={() => reset()}>Cancelar</button></div>
      </>
    )
  else if (selected && mode === 'place')
    side = (
      <>
        <h2>Ajustar posição</h2>
        <p><strong>{selected.name}</strong></p>
        <p>Clique no mapa ou arraste o marcador até a posição correta.</p>
        <p className="muted">{draft ? formatPosition(draft) : 'Nenhuma posição marcada.'}</p>
        {error && <p className="notice error" role="alert">{error}</p>}
        <div className="actions end">
          <button onClick={() => reset()}>Cancelar</button>
          <button className="primary" disabled={!picked} onClick={savePosition}>Salvar posição</button>
        </div>
      </>
    )
  else if (selected && mode === 'edit')
    side = (
      <>
        <h2>Editar estabelecimento</h2>
        <EstablishmentForm key={selected.id} initial={selected} picked={picked} brands={brands} submitLabel="Salvar"
          onPosition={setDraft} onCancel={() => reset()}
          onSubmit={async (data) => { await updateEstablishment(selected.id, data); reset() }} />
      </>
    )
  else if (selected)
    side = (
      <>
        <button className="icon-button panel-close" aria-label="Fechar detalhes" onClick={() => setSelectedId(null)}>
          <Icon name="close" />
        </button>
        <EstablishmentDetails item={selected} />
        <div className="actions">
          <button className="primary" onClick={() => reset('edit', getPosition(selected))}>Editar</button>
          <button onClick={() => { reset('place', getPosition(selected)); setFocus(getPosition(selected)) }}>Ajustar posição</button>
          <button className="danger-text" onClick={() => setDeleting(true)}>Excluir</button>
        </div>
      </>
    )

  return (
    <div className="map-page">
      <MapView items={visible} theme={theme} selectedId={selectedId} draft={draft} picking={mode !== 'view'}
        focus={focus} onSelect={onSelect} onPick={onPick} />

      <div className="map-tools">
        <button onClick={() => setPanelOpen(!panelOpen)} aria-expanded={panelOpen}><Icon name="filter" />Filtros</button>
        <button className="primary" disabled={mode !== 'view'} onClick={() => { setSelectedId(null); reset('add') }}>
          <Icon name="plus" />Cadastrar concorrente
        </button>
      </div>

      {panelOpen && (
        <aside className="map-panel filters" aria-label="Filtros">
          <LayerControl filtered={filtered} visible={layers} onChange={setLayers} />
          <FilterFields items={items} filters={filters} onChange={onFilters} showType />
          <button onClick={() => onFilters(EMPTY_FILTERS)}>Limpar filtros</button>
          {filters.query.trim() && (
            <ul className="results">
              {filtered.slice(0, 20).map((e) => (
                <li key={e.id}>
                  <button disabled={mode !== 'view'} onClick={() => { setSelectedId(e.id); setFocus(getPosition(e)) }}>
                    {e.name}<small>{[e.externalCode, e.city].filter(Boolean).join(' · ')}</small>
                  </button>
                </li>
              ))}
              {filtered.length === 0 && <li className="muted">Nenhum resultado.</li>}
              {filtered.length > 20 && <li className="muted">Mostrando 20 de {filtered.length}.</li>}
            </ul>
          )}
        </aside>
      )}

      {side && <aside className="map-panel side" aria-label="Estabelecimento">{side}</aside>}
      {items.length === 0 && mode === 'view' && (
        <p className="map-empty">Nenhum estabelecimento cadastrado. <a href="#/importacoes">Importe uma planilha</a> ou cadastre um concorrente no mapa.</p>
      )}
      {deleting && selected && <DeleteDialog item={selected} onClose={() => setDeleting(false)} />}
    </div>
  )
}
