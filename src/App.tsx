import { lazy, Suspense, useEffect, useState } from 'react'
import { AppLayout } from './components/Layout/AppLayout'
import { useEstablishments } from './hooks/useEstablishments'
import { BrandIconsContext, useBrandIconsSource } from './hooks/useBrandIcons'
import { useRoute } from './hooks/useRoute'
import { useTheme } from './hooks/useTheme'
import { requestPersistence } from './services/storage/settings'
import { DashboardPage } from './pages/DashboardPage/DashboardPage'
import { StoresPage } from './pages/StoresPage/StoresPage'
import { EMPTY_FILTERS, type Filters } from './utils/filters'
import { DEFAULT_ANALYSIS, type AnalysisConfig } from './constants/analysis'
import { DEFAULT_SALES_PERIOD, type SalesPeriod } from './types/sales'

const MapPage = lazy(() => import('./pages/MapPage/MapPage'))
const ImportPage = lazy(() => import('./pages/ImportPage/ImportPage'))
const CompetitionPage = lazy(() => import('./pages/CompetitionPage/CompetitionPage'))
const SalesPage = lazy(() => import('./pages/SalesPage/SalesPage'))

export function App() {
  const route = useRoute()
  const [theme, toggleTheme] = useTheme()
  const { items, loading, error } = useEstablishments()
  const brandIcons = useBrandIconsSource()
  // Mantidos aqui para sobreviver à troca de tela.
  const [mapFilters, setMapFilters] = useState<Filters>(EMPTY_FILTERS)
  const [storeFilters, setStoreFilters] = useState<Filters>({ ...EMPTY_FILTERS, type: 'OWN' })
  // Parâmetros da análise de concorrência: valem até recarregar a página (não são gravados).
  const [analysisConfig, setAnalysisConfig] = useState<AnalysisConfig>(DEFAULT_ANALYSIS)
  // Período de vendas: o mesmo em Vendas, Dashboard, mapa (brick e loja) e Concorrência.
  const [salesPeriod, setSalesPeriod] = useState<SalesPeriod>(DEFAULT_SALES_PERIOD)

  useEffect(() => {
    // Reduz a chance de o navegador descartar os dados por falta de espaço.
    requestPersistence()
  }, [])

  let page
  if (error) page = <p className="notice error page">Não foi possível abrir o armazenamento local: {error}</p>
  else if (loading) page = <p className="page muted">Carregando dados…</p>
  else if (route.page === 'mapa')
    page = <MapPage items={items} theme={theme} filters={mapFilters} onFilters={setMapFilters} params={route.params} analysisConfig={analysisConfig}
      salesPeriod={salesPeriod} onSalesPeriod={setSalesPeriod} />
  else if (route.page === 'lojas')
    page = <StoresPage items={items} filters={storeFilters} onFilters={setStoreFilters} />
  else if (route.page === 'importacoes') page = <ImportPage items={items} />
  else if (route.page === 'concorrencia')
    page = <CompetitionPage items={items} config={analysisConfig} onConfig={setAnalysisConfig} params={route.params} salesPeriod={salesPeriod} />
  else if (route.page === 'vendas') page = <SalesPage items={items} period={salesPeriod} onPeriod={setSalesPeriod} />
  else page = <DashboardPage items={items} analysisConfig={analysisConfig} salesPeriod={salesPeriod} />

  return (
    <BrandIconsContext.Provider value={brandIcons}>
      <AppLayout page={route.page} theme={theme} onToggleTheme={toggleTheme}>
        <Suspense fallback={<p className="page muted">Carregando…</p>}>{page}</Suspense>
      </AppLayout>
    </BrandIconsContext.Provider>
  )
}
