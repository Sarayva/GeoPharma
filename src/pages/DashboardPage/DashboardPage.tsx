import { useLiveQuery } from 'dexie-react-hooks'
import { usePendencies } from '../../hooks/usePendencies'
import { getLastChange } from '../../services/storage/settings'
import type { Establishment } from '../../types/establishment'
import { countCities, isUnlocated } from '../../utils/establishment'
import { formatDateTime, formatNumber } from '../../utils/text'
import { TypeMark } from '../../components/Common/TypeMark'

export function DashboardPage({ items }: { items: Establishment[] }) {
  const lastChange = useLiveQuery(getLastChange, [])
  const own = items.filter((e) => e.type === 'OWN').length
  const missing = items.filter(isUnlocated).length
  const { withPendencies } = usePendencies(items)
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
      <p className="muted">Última atualização dos dados: {lastChange ? formatDateTime(lastChange) : 'nenhuma'}</p>
      {items.length === 0 ? (
        <section className="card">
          <h2>Comece pela sua rede</h2>
          <p>Importe a planilha de lojas próprias. Depois, adicione concorrentes por planilha ou clicando no mapa.</p>
          <a className="button primary" href="#/importacoes">Importar planilha</a>
        </section>
      ) : (
        <p className="notice">
          Os dados ficam apenas neste navegador. Gere um <a href="#/importacoes">backup</a> periodicamente para não perdê-los.
        </p>
      )}
    </div>
  )
}
