import { useEffect, useMemo, useState } from 'react'
import { Dialog } from '../../components/Common/Dialog'
import { TypeMark } from '../../components/Common/TypeMark'
import { FilterFields } from '../../components/Filters/FilterFields'
import { DeleteDialog } from '../../components/Store/DeleteDialog'
import { EstablishmentForm } from '../../components/Store/EstablishmentForm'
import { useBrands } from '../../hooks/useBrands'
import { useBricks } from '../../hooks/useBricks'
import { usePendencies } from '../../hooks/usePendencies'
import { IssueBadge } from '../../components/Common/IssueList'
import { formatCnpj } from '../../services/validation/normalize'
import { exportExcel } from '../../services/export/excelExport'
import { setActive, updateEstablishment } from '../../services/storage/establishments'
import type { Establishment } from '../../types/establishment'
import { formatPosition, getPosition } from '../../utils/coordinates'
import { displayAddress, isActive } from '../../utils/establishment'
import { applyFilters, EMPTY_FILTERS, type Filters } from '../../utils/filters'
import { compareText, errorMessage, plural } from '../../utils/text'

interface Props {
  items: Establishment[]
  filters: Filters
  onFilters: (f: Filters) => void
}

const PAGE_SIZE = 50
const TABS = [['OWN', 'Lojas próprias'], ['COMPETITOR', 'Concorrentes'], ['', 'Todos']] as const

export function StoresPage({ items, filters, onFilters }: Props) {
  const [pageIndex, setPageIndex] = useState(0)
  const [editing, setEditing] = useState<Establishment | null>(null)
  const [deleting, setDeleting] = useState<Establishment | null>(null)
  const [error, setError] = useState('')
  const brands = useBrands(items)
  const { bricks, brickOf } = useBricks(items)
  const { issuesOf } = usePendencies(items)

  // Atalhos vindos do Dashboard e do mapa: #/lojas?sem-local e #/lojas?pendencias
  useEffect(() => {
    const open = () => {
      if (location.hash.endsWith('?sem-local')) onFilters({ ...EMPTY_FILTERS, location: 'missing' })
      else if (location.hash.endsWith('?pendencias')) onFilters({ ...EMPTY_FILTERS, pending: 'yes' })
      else if (location.hash.endsWith('?inativos')) onFilters({ ...EMPTY_FILTERS, type: '', status: 'inactive' })
      else return
      history.replaceState(null, '', '#/lojas')
    }
    open()
    addEventListener('hashchange', open)
    return () => removeEventListener('hashchange', open)
  }, [onFilters])

  const rows = useMemo(
    () => applyFilters(items, filters, { brickOf, issuesOf }).sort((a, b) => compareText(a.name, b.name)),
    [items, filters, brickOf, issuesOf],
  )
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const current = Math.min(pageIndex, pages - 1)
  const change = (f: Filters) => { setPageIndex(0); onFilters(f) }

  return (
    <div className="page">
      <div className="page-head">
        <h1>Lojas</h1>
        <button disabled={!rows.length} onClick={() => exportExcel(rows, 'filtrados').catch((e) => setError(errorMessage(e)))}>
          Exportar resultado (Excel)
        </button>
      </div>
      <div className="tabs">
        {TABS.map(([v, label]) => (
          <button key={v} aria-pressed={filters.type === v} onClick={() => change({ ...filters, type: v, brand: '', category: '' })}>{label}</button>
        ))}
      </div>
      <div className="filter-bar">
        <FilterFields items={items} filters={filters} onChange={change} bricks={bricks} showLocation />
        <button onClick={() => change({ ...EMPTY_FILTERS, type: filters.type })}>Limpar</button>
      </div>
      {error && <p className="notice error" role="alert">{error}</p>}
      <p className="muted" role="status">{plural(rows.length, 'registro', 'registros')}</p>
      {rows.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Código</th><th>Nome</th><th>Bandeira</th><th>Endereço</th><th>Município</th><th>Coordenadas</th><th>Ações</th></tr>
            </thead>
            <tbody>
              {rows.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE).map((e) => {
                const p = getPosition(e)
                return (
                  <tr key={e.id} className={isActive(e) ? undefined : 'inactive'}>
                    <td className="nowrap">{formatCnpj(e.externalCode) || '—'}</td>
                    <td><span className="name-cell"><TypeMark type={e.type} label={false} />{e.name}{!isActive(e) && <span className="badge muted-badge">Inativo</span>}<IssueBadge issues={issuesOf(e)} /></span></td>
                    <td>{e.brand || '—'}</td>
                    <td>{displayAddress(e) || '—'}</td>
                    <td>{[e.city, e.state].filter(Boolean).join(' - ') || '—'}</td>
                    <td className="nowrap">{p ? formatPosition(p) : <span className="badge">Sem localização</span>}</td>
                    <td className="nowrap">
                      <a className="link" href={`#/mapa?id=${encodeURIComponent(e.id)}${p ? '' : '&posicionar'}`}>{p ? 'Mapa' : 'Posicionar'}</a>
                      {p && <a className="link" href={`#/mapa?id=${encodeURIComponent(e.id)}&posicionar`}>Corrigir local</a>}
                      <button className="link" onClick={() => setEditing(e)}>Editar</button>
                      <button className="link" onClick={() => setActive(e.id, !isActive(e)).catch((err) => setError(errorMessage(err)))}>{isActive(e) ? 'Inativar' : 'Reativar'}</button>
                      <button className="link danger-text" onClick={() => setDeleting(e)}>Excluir</button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="empty">{items.length ? 'Nenhum registro corresponde aos filtros.' : <>Nenhum registro cadastrado. <a href="#/importacoes">Importar planilha</a></>}</p>
      )}
      {pages > 1 && (
        <div className="actions">
          <button disabled={current === 0} onClick={() => setPageIndex(current - 1)}>Anterior</button>
          <span className="muted">Página {current + 1} de {pages}</span>
          <button disabled={current === pages - 1} onClick={() => setPageIndex(current + 1)}>Próxima</button>
        </div>
      )}
      {editing && (
        <Dialog title="Editar estabelecimento" onClose={() => setEditing(null)}>
          <EstablishmentForm initial={editing} brands={brands} submitLabel="Salvar" onCancel={() => setEditing(null)}
            onSubmit={async (data) => { await updateEstablishment(editing.id, data); setEditing(null) }} />
        </Dialog>
      )}
      {deleting && <DeleteDialog item={deleting} onClose={() => setDeleting(null)} />}
    </div>
  )
}
