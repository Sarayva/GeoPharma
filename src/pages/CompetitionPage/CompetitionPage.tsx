import { useEffect, useMemo, useState } from 'react'
import { AnalysisSettings } from '../../components/Competition/AnalysisSettings'
import { BrickTable } from '../../components/Competition/BrickTable'
import { StoreTable } from '../../components/Competition/StoreTable'
import { PRESSURE_LABEL, type AnalysisConfig, type Pressure } from '../../constants/analysis'
import { useBricks } from '../../hooks/useBricks'
import { useCompetition } from '../../hooks/useCompetition'
import { useSales, useSalesView, useStoreSales } from '../../hooks/useSales'
import { describeRange } from '../../services/sales/periods'
import type { SalesPeriod } from '../../types/sales'
import { summarizeBricks } from '../../services/analysis/brickSummary'
import type { StoreAnalysis } from '../../services/analysis/competition'
import { brickTitle } from '../../services/bricks/bricks'
import { exportAnalysis } from '../../services/export/analysisExport'
import type { Establishment } from '../../types/establishment'
import { cityKey, isActive } from '../../utils/establishment'
import { compareText, errorMessage, normalize, plural } from '../../utils/text'

interface Props {
  items: Establishment[]
  config: AnalysisConfig
  onConfig: (c: AnalysisConfig) => void
  params: URLSearchParams
  salesPeriod: SalesPeriod
}

/** '' todas · classe · NONE = sem concorrente até R3 */
type PressureFilter = '' | Pressure | 'NONE'

export default function CompetitionPage({ items, config, onConfig, params, salesPeriod }: Props) {
  const [tab, setTab] = useState<'stores' | 'bricks'>('stores')
  const [city, setCity] = useState('')
  const [brick, setBrick] = useState('')
  const [pressure, setPressure] = useState<PressureFilter>('')
  const [brand, setBrand] = useState('')
  const [error, setError] = useState('')

  // Atalhos vindos do Dashboard: #/concorrencia?classe=HIGH e #/concorrencia?sem-concorrente
  useEffect(() => {
    const classe = params.get('classe')
    if (classe === 'HIGH' || classe === 'MEDIUM' || classe === 'LOW') setPressure(classe)
    else if (params.has('sem-concorrente')) setPressure('NONE')
    else return
    setTab('stores')
    history.replaceState(null, '', '#/concorrencia')
  }, [params])

  // Ao filtrar uma bandeira, contagens, pontuação e tercis consideram só ela.
  const { results } = useCompetition(items, config, brand)
  const { bricks, brickOf } = useBricks(items)
  const sales = useSales(items)
  const salesView = useSalesView(sales, salesPeriod)
  const salesOf = useStoreSales(sales, salesView)
  const salesColumns = salesView ? { of: salesOf, hasPrevious: !!salesView.previous } : undefined
  const salesLabel = salesView ? `${describeRange(salesView.range)}${salesView.previous ? ` comparado com ${describeRange(salesView.previous)}` : ''}` : ''
  const brickText = (r: StoreAnalysis) => {
    if (!bricks) return '…'
    const b = brickOf(r.store)
    return b ? brickTitle(b) : 'Fora dos bricks'
  }

  const options = useMemo(() => {
    const active = items.filter(isActive)
    const cities = new Map<string, string>()
    for (const e of active) if (e.type === 'OWN' && e.city) cities.set(cityKey(e), e.city)
    const brands = new Map<string, string>()
    for (const e of active) if (e.type === 'COMPETITOR' && e.brand) brands.set(normalize(e.brand), e.brand)
    const sort = (m: Map<string, string>) => [...m].sort((a, b) => compareText(a[1], b[1]))
    return { cities: sort(cities), brands: sort(brands) }
  }, [items])

  const rows = results.filter(
    (r) =>
      (!city || cityKey(r.store) === city) &&
      (!brick || (brickOf(r.store)?.code ?? '') === brick) &&
      (!pressure || (pressure === 'NONE' ? r.counts[2] === 0 : r.pressure === pressure)),
  )
  const brickRows = useMemo(
    () => (bricks ? summarizeBricks(items, results, bricks, brickOf, brand) : []),
    [items, results, bricks, brickOf, brand],
  )
  const tally = (p: Pressure) => rows.filter((r) => r.pressure === p).length

  return (
    <div className="page">
      <div className="page-head">
        <h1>Concorrência</h1>
        <button disabled={!results.length} onClick={() => exportAnalysis(rows, brickRows, config, brickText, brand, salesColumns && { ...salesColumns, label: salesLabel }).catch((e) => setError(errorMessage(e)))}>
          Exportar (Excel)
        </button>
      </div>
      <AnalysisSettings config={config} onChange={onConfig} />
      <div className="tabs">
        <button aria-pressed={tab === 'stores'} onClick={() => setTab('stores')}>Por loja</button>
        <button aria-pressed={tab === 'bricks'} onClick={() => setTab('bricks')}>Por brick</button>
      </div>
      <div className="filter-bar">
        {tab === 'stores' && (
          <>
            <label className="field">
              <span>Município</span>
              <select value={city} onChange={(e) => setCity(e.target.value)}>
                <option value="">Todos</option>
                {options.cities.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Brick</span>
              <select value={brick} onChange={(e) => setBrick(e.target.value)}>
                <option value="">Todos</option>
                {bricks?.map((b) => <option key={b.code} value={b.code}>{brickTitle(b)}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Pressão</span>
              <select value={pressure} onChange={(e) => setPressure(e.target.value as PressureFilter)}>
                <option value="">Todas</option>
                {(['HIGH', 'MEDIUM', 'LOW'] as const).map((p) => <option key={p} value={p}>{PRESSURE_LABEL[p]}</option>)}
                <option value="NONE">Sem concorrente até {config.radii[2]} m</option>
              </select>
            </label>
          </>
        )}
        <label className="field">
          <span>Bandeira do concorrente</span>
          <select value={brand} onChange={(e) => setBrand(e.target.value)}>
            <option value="">Todas</option>
            {options.brands.map(([k, label]) => <option key={k} value={label}>{label}</option>)}
          </select>
        </label>
        {(city || brick || pressure || brand) && (
          <button onClick={() => { setCity(''); setBrick(''); setPressure(''); setBrand('') }}>Limpar</button>
        )}
      </div>
      {error && <p className="notice error" role="alert">{error}</p>}
      {tab === 'stores' ? (
        <>
          <p className="muted" role="status">
            {plural(rows.length, 'loja', 'lojas')} · Alta {tally('HIGH')} · Média {tally('MEDIUM')} · Baixa {tally('LOW')}
            {brand && ` · considerando só ${brand}`} · ⚠ = distâncias podem estar imprecisas
            {salesView && <> · Venda: {salesLabel} (<a href="#/vendas">mudar o período</a>)</>}
          </p>
          <StoreTable rows={rows} config={config} brickText={brickText} sales={salesColumns} />
        </>
      ) : (
        <>
          <p className="muted" role="status">
            Participação FSP = lojas FSP ÷ (lojas FSP + concorrentes ativos) no brick{brand && `, considerando só ${brand}`}.
          </p>
          <BrickTable rows={brickRows} />
        </>
      )}
    </div>
  )
}
