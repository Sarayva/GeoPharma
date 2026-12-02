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
import { useBricks } from '../../hooks/useBricks'
import { useCompetition } from '../../hooks/useCompetition'
import { NearbyPanel } from '../../components/Competition/NearbyPanel'
import type { Rings } from '../../components/Map/radiusLayers'
import type { AnalysisConfig } from '../../constants/analysis'
import { usePendencies } from '../../hooks/usePendencies'
import { formatCnpj } from '../../services/validation/normalize'
import type { Theme } from '../../hooks/useTheme'
import { brickTitle, findBrick } from '../../services/bricks/bricks'
import { setActive, updateEstablishment } from '../../services/storage/establishments'
import type { Establishment, Position } from '../../types/establishment'
import { formatPosition, getPosition } from '../../utils/coordinates'
import { isActive } from '../../utils/establishment'
import { applyFilters, EMPTY_FILTERS, type Filters } from '../../utils/filters'
import { errorMessage, formatNumber } from '../../utils/text'

interface Props {
  items: Establishment[]
  theme: Theme
  filters: Filters
  onFilters: (f: Filters) => void
  params: URLSearchParams
  analysisConfig: AnalysisConfig
}

/** view: consulta · place: ajuste de posição · add: novo concorrente · edit: edição completa */
type Mode = 'view' | 'place' | 'add' | 'edit'

export default function MapPage({ items, theme, filters, onFilters, params, analysisConfig }: Props) {
  const [layers, setLayers] = useState<LayerVisibility>({ OWN: true, COMPETITOR: true, BRICKS: true })
  const [panelOpen, setPanelOpen] = useState(() => innerWidth > 800)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>('view')
  const [draft, setDraft] = useState<Position | null>(null)
  // Última posição vinda do mapa; diferente de `draft`, não muda com a digitação no formulário.
  const [picked, setPicked] = useState<Position | null>(null)
  const [focus, setFocus] = useState<Position | null>(null)
  // Raios de análise da loja própria selecionada.
  const [showRadii, setShowRadii] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  const brands = useBrands(items)
  const { bricks, brickOf } = useBricks(items)
  const { issuesOf } = usePendencies(items)
  const filtered = useMemo(() => applyFilters(items, filters, { brickOf }), [items, filters, brickOf])
  const visible = useMemo(() => filtered.filter((e) => layers[e.type]), [filtered, layers])
  const selected = items.find((e) => e.id === selectedId) ?? null
  const { byStore } = useCompetition(items, analysisConfig)
  const analysis = selected?.type === 'OWN' ? byStore.get(selected.id) : undefined
  const radiiOn = showRadii && !!analysis && mode === 'view'
  const center = analysis ? getPosition(analysis.store) : null
  const rings = useMemo<Rings | null>(
    () => (radiiOn && center ? { center, radii: analysisConfig.radii } : null),
    // Reenquadra só quando a loja, a posição ou os raios mudam, não a cada alteração de dados.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [radiiOn, center?.latitude, center?.longitude, analysisConfig.radii],
  )
  const highlight = useMemo(
    () => (radiiOn && analysis ? new Set([analysis.store.id, ...analysis.nearby.map((n) => n.establishment.id)]) : null),
    [radiiOn, analysis],
  )

  /** Popup do brick: contagens dentro dele, no resultado filtrado atual. */
  const describeBrick = useCallback((code: string) => {
    const brick = bricks?.find((b) => b.code === code)
    const inside = filtered.filter((e) => brickOf(e)?.code === code)
    const own = inside.filter((e) => e.type === 'OWN').length
    const filteredNote = Object.entries(filters).some(([, v]) => v !== '')
    const root = document.createElement('div')
    const line = (tag: string, text: string, className = '') => {
      const el = root.appendChild(document.createElement(tag))
      el.textContent = text
      if (className) el.className = className
    }
    line('strong', brick ? brickTitle(brick) : code)
    if (brick && brick.name) line('div', brick.name, 'muted')
    line('div', `Lojas próprias: ${formatNumber(own)}`)
    line('div', `Concorrentes: ${formatNumber(inside.length - own)}`)
    if (filteredNote) line('div', 'Contagem com os filtros atuais.', 'muted')
    return root
  }, [bricks, brickOf, filtered, filters])

  /** Texto do brick de uma posição, para o painel de detalhes. */
  const brickText = (p: Position | null) => {
    if (!p) return '—'
    if (!bricks) return 'Carregando…'
    const b = findBrick(bricks, p.latitude, p.longitude)
    return b ? brickTitle(b) : 'Fora dos bricks mapeados'
  }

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
    // Com os raios ligados, o mapa é enquadrado no maior raio (em vez de só centralizar na loja).
    setFocus(params.has('raios') && target.type === 'OWN' ? null : position)
    reset(params.has('posicionar') ? 'place' : 'view', params.has('posicionar') ? position : null)
    // "Ver no mapa" vindo da tela Concorrência abre com os raios ligados.
    setShowRadii(params.has('raios'))
    // Só quando o link muda; alterações nos dados não devem reposicionar o mapa.
    // Remove os parâmetros para que o mesmo link possa ser reaberto.
    history.replaceState(null, '', '#/mapa')
  }, [params]) // eslint-disable-line react-hooks/exhaustive-deps

  // Esc cancela "Posicionar", "Ajustar posição" e "Cadastrar concorrente" sem gravar nada.
  // Com um diálogo aberto, o Esc pertence ao diálogo.
  useEffect(() => {
    if (mode !== 'place' && mode !== 'add') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return
      e.preventDefault()
      reset()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [mode, reset])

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
      await updateEstablishment(selected.id, { ...draft, locationSource: 'MANUAL', locationConfirmedAt: new Date().toISOString() })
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
        <p>Clique no mapa na posição do estabelecimento. Esc cancela.</p>
        <div className="actions end"><button onClick={() => reset()}>Cancelar</button></div>
      </>
    )
  else if (selected && mode === 'place')
    side = (
      <>
        <h2>Ajustar posição</h2>
        <p><strong>{selected.name}</strong></p>
        <p>Clique no mapa ou arraste o marcador até a posição correta. Esc cancela.</p>
        <p className="muted">{draft ? formatPosition(draft) : 'Nenhuma posição marcada.'}</p>
        {draft && <p className="muted">Brick: {brickText(draft)}</p>}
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
        <EstablishmentDetails item={selected} brick={brickText(getPosition(selected))} issues={issuesOf(selected)} />
        {analysis && <NearbyPanel analysis={analysis} config={analysisConfig} showRadii={showRadii} onToggleRadii={setShowRadii} />}
        <div className="actions">
          {selected.locationSource === 'AUTO_CORRECTED' && !selected.locationConfirmedAt && getPosition(selected) && (
            <button title="A posição corrigida está certa no mapa" onClick={() => updateEstablishment(selected.id, { locationConfirmedAt: new Date().toISOString() }).catch((e) => setError(errorMessage(e)))}>
              Confirmar posição
            </button>
          )}
          <button className="primary" onClick={() => reset('edit', getPosition(selected))}>Editar</button>
          <button onClick={() => { reset('place', getPosition(selected)); setFocus(getPosition(selected)) }}>Ajustar posição</button>
          <button onClick={() => setActive(selected.id, !isActive(selected)).catch((e) => setError(errorMessage(e)))}>{isActive(selected) ? 'Inativar' : 'Reativar'}</button>
          <button className="danger-text" onClick={() => setDeleting(true)}>Excluir</button>
        </div>
        {error && <p className="notice error" role="alert">{error}</p>}
      </>
    )

  return (
    <div className="map-page">
      <MapView items={visible} theme={theme} bricks={bricks} showBricks={layers.BRICKS} describeBrick={describeBrick}
        selectedId={selectedId} draft={draft} picking={mode !== 'view'} focus={focus} onSelect={onSelect} onPick={onPick}
        rings={rings} highlight={highlight} />

      <div className="map-tools">
        <button onClick={() => setPanelOpen(!panelOpen)} aria-expanded={panelOpen}><Icon name="filter" />Filtros</button>
        <button className="primary" disabled={mode !== 'view'} onClick={() => { setSelectedId(null); reset('add') }}>
          <Icon name="plus" />Cadastrar concorrente
        </button>
      </div>

      {panelOpen && (
        <aside className="map-panel filters" aria-label="Filtros">
          <LayerControl filtered={filtered} visible={layers} onChange={setLayers} brickCount={bricks?.length ?? null} />
          <FilterFields items={items} filters={filters} onChange={onFilters} bricks={bricks} showType />
          <button onClick={() => onFilters(EMPTY_FILTERS)}>Limpar filtros</button>
          {filters.query.trim() && (
            <ul className="results">
              {filtered.slice(0, 20).map((e) => (
                <li key={e.id}>
                  <button disabled={mode !== 'view'} onClick={() => { setSelectedId(e.id); setFocus(getPosition(e)) }}>
                    {e.name}<small>{[formatCnpj(e.externalCode), e.city].filter(Boolean).join(' · ')}</small>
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
