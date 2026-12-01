import { useState } from 'react'
import type { ImportRow, RowAction } from '../../services/excel/validateImport'
import { displayAddress } from '../../utils/establishment'
import { formatNumber } from '../../utils/text'

interface Props {
  rows: ImportRow[]
  actionOf: (r: ImportRow) => RowAction
  onAction: (rows: ImportRow[], action: RowAction) => void
}

const ACTION_LABEL: Record<RowAction, string> = { create: 'Criar', update: 'Atualizar existente', skip: 'Ignorar' }
const PAGE_SIZE = 50

const hasError = (r: ImportRow) => r.issues.some((i) => i.level === 'error')
const VIEWS = {
  all: ['Todas', () => true],
  error: ['Com erro', hasError],
  duplicate: ['Duplicidades', (r: ImportRow) => r.duplicate && !hasError(r)],
  warning: ['Outros avisos', (r: ImportRow) => !r.duplicate && !hasError(r) && r.issues.length > 0],
  ok: ['Sem avisos', (r: ImportRow) => r.issues.length === 0],
} as const
type View = keyof typeof VIEWS

/** Resultado da validação, com a ação escolhida para cada linha. */
export function ReviewTable({ rows, actionOf, onAction }: Props) {
  const [view, setView] = useState<View>('all')
  const [pageIndex, setPageIndex] = useState(0)
  const shown = rows.filter(VIEWS[view][1])
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  const current = Math.min(pageIndex, pages - 1)
  const duplicates = rows.filter((r) => r.duplicate && r.actions.length > 1)
  return (
    <>
      <div className="tabs">
        {(Object.keys(VIEWS) as View[]).map((v) => (
          <button key={v} aria-pressed={view === v} onClick={() => { setView(v); setPageIndex(0) }}>
            {VIEWS[v][0]} ({formatNumber(rows.filter(VIEWS[v][1]).length)})
          </button>
        ))}
      </div>
      {duplicates.length > 0 && (
        <div className="notice warning">
          <p>Há possíveis duplicidades. Por padrão elas são ignoradas; escolha o que fazer linha a linha ou com todas:</p>
          <div className="actions">
            <button onClick={() => onAction(duplicates, 'skip')}>Ignorar todas</button>
            {duplicates.some((r) => r.actions.includes('update')) && (
              <button onClick={() => onAction(duplicates, 'update')}>Atualizar existentes</button>
            )}
          </div>
        </div>
      )}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Linha</th><th>Código</th><th>Nome</th><th>Bandeira</th><th>Endereço</th><th>Município</th><th>Validação</th><th>Ação</th></tr></thead>
          <tbody>
            {shown.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE).map((r) => (
              <tr key={r.rowNumber}>
                <td>{r.rowNumber}</td>
                <td>{r.data.externalCode}</td>
                <td>{r.data.name}</td>
                <td>{r.data.brand}</td>
                <td>{displayAddress(r.data)}</td>
                <td>{[r.data.city, r.data.state].filter(Boolean).join(' - ')}</td>
                <td>{r.issues.length ? r.issues.map((i) => <div key={i.message} className={`issue ${i.level}`}>{i.level === 'error' ? 'Erro: ' : ''}{i.message}</div>) : 'OK'}</td>
                <td>
                  <select aria-label={`Ação da linha ${r.rowNumber}`} value={actionOf(r)} disabled={r.actions.length === 1}
                    onChange={(e) => onAction([r], e.target.value as RowAction)}>
                    {r.actions.map((a) => <option key={a} value={a}>{ACTION_LABEL[a]}</option>)}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="actions">
          <button disabled={current === 0} onClick={() => setPageIndex(current - 1)}>Anterior</button>
          <span className="muted">Página {current + 1} de {pages}</span>
          <button disabled={current === pages - 1} onClick={() => setPageIndex(current + 1)}>Próxima</button>
        </div>
      )}
    </>
  )
}
