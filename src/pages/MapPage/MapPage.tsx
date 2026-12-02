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
import { BrickPanel } from '../../components/Sales/BrickPanel'
import { StoreSales } from '../../components/Sales/StoreSales'
import { useSales, useSalesView } from '../../hooks/useSales'
import { useBrandIcons } from '../../hooks/useBrandIcons'
import { BrandIconsDialog } from '../../components/Map/BrandIconsDialog'
import { brandKey } from '../../services/icons/brandIcons'
import type { SalesPeriod } from '../../types/sales'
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
import { errorMessage } from '../../utils/text'

interface Props {
  items: Establishment[]
  theme: Theme
  filters: Filters
  onFilters: (f: Filters) => void
  params: URLSearchParams
  analysisConfig: AnalysisConfig
  salesPeriod: SalesPeriod
  onSalesPeriod: (p: SalesPeriod) => void
}

/** view: consulta · place: ajuste de posição · add: novo concorrente · edit: edição completa */
type Mode = 'view' | 'place' | 'add' | 'edit'

export default function MapPage({ items, theme, filters, onFilters, params, analysisConfig, salesPeriod, onSalesPeriod }: Props) {
  const [layers, setLayers] = useState<LayerVisibility>({ OWN: true, COMPETITOR: true, BRICKS: true })
  // Redes de concorrentes escondidas na legenda (chave da rede).
  const [hiddenBrands, setHiddenBrands] = useState<Set<string>>(new Set())
  const [panelOpen, setPanelOpen] = useState(() => innerWidth > 800)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // Brick aberto no painel lateral (clique no brick, fora dos marcadores).
  const [brickCode, setBrickCode] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>('view')
  const [draft, setDraft] = useState<Position | null>(null)
  // Última posição vinda do mapa; diferente de `draft`, não muda com a digitação no formulário.
  const [picked, setPicked] = useState<Position | null>(null)
  const [focus, setFocus] = useState<Position | null>(null)
  // Raios de análise da loja própria selecionada.
  const [showRadii, setShowRadii] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [editingIcons, setEditingIcons] = useState(false)
  const { markerId } = useBrandIcons()
  const [error, setError] = useState('')

  const brands = useBrands(items)
  const { bricks, brickOf } = useBricks(items)
  const { issuesOf } = usePendencies(items)
  const sales = useSales(items)
  const salesView = useSalesView(sales, salesPeriod)
  const filtered = useMemo(() => applyFilters(items, filters, { brickOf }), [items, filters, brickOf])
  const visible = useMemo(
    () => filtered.filter((e) => layers[e.type] && !(e.type === 'COMPETITOR' && hiddenBrands.has(brandKey(e)))),
    [filtered, layers, hiddenBrands],
  )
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

  /** Painel do brick: contagens no resultado filtrado; vendas de todas as lojas próprias do brick. */
  const brickInside = useMemo(() => (brickCode ? filtered.filter((e) => brickOf(e)?.code === brickCode) : []), [brickCode, filtered, brickOf])
  const brickStores = useMemo(() => (brickCode ? items.filter((e) => e.type === 'OWN' && brickOf(e)?.code === brickCode) : []), [brickCode, items, brickOf])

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
    if (id) setBrickCode(null)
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
        {selected.type === 'OWN' && <StoreSales storeId={selected.id} sales={sales} view={salesView} />}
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
  else if (brickCode && mode === 'view')
    side = (
      <>
        <button className="icon-button panel-close" aria-label="Fechar brick" onClick={() => setBrickCode(null)}>
          <Icon name="close" />
        </button>
        <BrickPanel brick={bricks?.find((b) => b.code === brickCode)} code={brickCode} inside={brickInside} ownStores={brickStores}
          filtered={Object.values(filters).some((v) => v !== '' && v !== 'active')} sales={sales} view={salesView}
          period={salesPeriod} onPeriod={onSalesPeriod}
          onSelectStore={(id) => { setSelectedId(id); setBrickCode(null); setFocus(getPosition(items.find((e) => e.id === id) ?? { latitude: null, longitude: null })) }} />
      </>
    )

  return (
    <div className="map-page">
      <MapView items={visible} theme={theme} bricks={bricks} showBricks={layers.BRICKS} selectedBrick={brickCode} onBrick={setBrickCode}
        selectedId={selectedId} draft={draft} picking={mode !== 'view'} focus={focus} onSelect={onSelect} onPick={onPick}
        rings={rings} highlight={highlight} markerId={markerId} />

      <div className="map-tools">
        <button onClick={() => setPanelOpen(!panelOpen)} aria-expanded={panelOpen}><Icon name="filter" />Filtros</button>
        <button className="primary" disabled={mode !== 'view'} onClick={() => { setSelectedId(null); reset('add') }}>
          <Icon name="plus" />Cadastrar concorrente
        </button>
      </div>

      {panelOpen && (
        <aside className="map-panel filters" aria-label="Filtros">
          <LayerControl filtered={filtered} visible={layers} brickCount={bricks?.length ?? null} onEditIcons={() => setEditingIcons(true)}
            hiddenBrands={hiddenBrands} onHiddenBrands={setHiddenBrands}
            onChange={(v) => { setLayers(v); if (!v.BRICKS) setBrickCode(null) }} />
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
      {editingIcons && <BrandIconsDialog items={items} onClose={() => setEditingIcons(false)} />}
    </div>
  )
}
