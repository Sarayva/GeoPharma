import { usePendencies } from '../../hooks/usePendencies'
import type { Establishment } from '../../types/establishment'
import { countCities, isActive, isUnlocated } from '../../utils/establishment'
import { formatNumber, plural } from '../../utils/text'
import { DataProtectionCard } from '../../components/Common/DataProtectionCard'
import { PressureCard } from '../../components/Competition/PressureCard'
import type { AnalysisConfig } from '../../constants/analysis'
import { TypeMark } from '../../components/Common/TypeMark'
import { SalesCard } from '../../components/Sales/SalesCard'
import type { SalesPeriod } from '../../types/sales'

interface Props {
  items: Establishment[]
  analysisConfig: AnalysisConfig
  salesPeriod: SalesPeriod
}

export function DashboardPage({ items: all, analysisConfig, salesPeriod }: Props) {
  // Inativos ficam fora das contagens.
  const items = all.filter(isActive)
  const inactive = all.length - items.length
  const own = items.filter((e) => e.type === 'OWN').length
  const missing = items.filter(isUnlocated).length
  const { withPendencies } = usePendencies(all)
  return (
    <div className="page">
      <h1>Dashboard</h1>
      <div className="tiles">
        <a className="tile" href="#/lojas"><TypeMark type="OWN" /><strong data-testid="own">{formatNumber(own)}</strong><span>lojas próprias cadastradas</span></a>
        <a className="tile" href="#/mapa"><TypeMark type="COMPETITOR" /><strong data-testid="competitor">{formatNumber(items.length - own)}</strong><span>concorrentes cadastrados</span></a>
        <div className="tile"><span>Municípios</span><strong>{formatNumber(countCities(items))}</strong><span>com estabelecimentos</span></div>
        <a className={missing ? 'tile attention' : 'tile'} href="#/lojas?sem-local"><span>Sem coordenadas</span><strong>{formatNumber(missing)}</strong><span>{missing ? 'registros a localizar' : 'todos localizados'}</span></a>
        <a className={withPendencies ? 'tile attention' : 'tile'} href="#/lojas?pendencias"><span>Registros com pendências</span><strong data-testid="pendencies">{formatNumber(withPendencies)}</strong><span>{withPendencies ? 'a revisar' : 'nenhuma pendência'}</span></a>
      </div>
      {inactive > 0 && <p className="muted" data-testid="inactive">{plural(inactive, 'registro inativo', 'registros inativos')} fora das contagens. <a href="#/lojas?inativos">Ver inativos</a></p>}
      {all.length === 0 && (
        <section className="card">
          <h2>Comece pela sua rede</h2>
          <p>Importe a planilha de lojas próprias. Depois, adicione concorrentes por planilha ou clicando no mapa.</p>
          <a className="button primary" href="#/importacoes">Importar planilha</a>
        </section>
      )}
      <SalesCard items={all} period={salesPeriod} />
      <PressureCard items={all} config={analysisConfig} />
      <DataProtectionCard hasData={all.length > 0} />
    </div>
  )
}
