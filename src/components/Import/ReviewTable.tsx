import { useState } from 'react'
import type { ImportRow, RowAction } from '../../services/excel/validateImport'
import { formatCnpj } from '../../services/validation/normalize'
import { displayAddress } from '../../utils/establishment'
import { formatNumber } from '../../utils/text'
import { IssueList } from '../Common/IssueList'

interface Props {
  rows: ImportRow[]
  actionOf: (r: ImportRow) => RowAction
  onAction: (rows: ImportRow[], action: RowAction) => void
}

const ACTION_LABEL: Record<RowAction, string> = { review: 'Revisar…', create: 'Criar', update: 'Atualizar existente', skip: 'Ignorar' }
const PAGE_SIZE = 50

const blocked = (r: ImportRow) => r.issues.some((i) => i.level === 'ERROR' || i.level === 'BLOCKING')
const warned = (r: ImportRow) => r.issues.some((i) => i.level === 'WARNING' && i.code !== 'DUPLICATE' && i.code !== 'POSSIBLE_DUPLICATE')
const VIEWS = {
  all: ['Todas', () => true],
  error: ['Com erro', blocked],
  duplicate: ['Duplicidades', (r: ImportRow) => r.duplicate !== null],
  warning: ['Outros avisos', (r: ImportRow) => !blocked(r) && r.duplicate === null && warned(r)],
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
  const duplicates = rows.filter((r) => r.duplicate !== null && r.actions.length > 1)
  const pending = rows.filter((r) => actionOf(r) === 'review').length
  const canApply = (a: RowAction) => duplicates.some((r) => r.actions.includes(a))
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
        <div className={pending ? 'notice warning' : 'notice'}>
          <p>
            {pending
              ? `${formatNumber(pending)} possível(is) duplicidade(s) aguardando revisão. Escolha a ação linha a linha ou para todas:`
              : 'Duplicidades: confira as ações escolhidas ou aplique uma ação a todas:'}
          </p>
          <div className="actions">
            {canApply('update') && <button onClick={() => onAction(duplicates, 'update')}>Atualizar existentes</button>}
            {canApply('create') && <button onClick={() => onAction(duplicates, 'create')}>Criar todas</button>}
            <button onClick={() => onAction(duplicates, 'skip')}>Ignorar todas</button>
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
                <td className="nowrap">{formatCnpj(r.data.externalCode)}</td>
                <td>{r.data.name}</td>
                <td>{r.data.brand}</td>
                <td>{displayAddress(r.data)}</td>
                <td>{[r.data.city, r.data.state].filter(Boolean).join(' - ')}</td>
                <td>{r.issues.length ? <IssueList issues={r.issues} /> : 'OK'}</td>
                <td>
                  <select aria-label={`Ação da linha ${r.rowNumber}`} value={actionOf(r)} disabled={r.actions.length === 1}
                    className={actionOf(r) === 'review' ? 'needs-review' : undefined}
                    onChange={(e) => onAction([r], e.target.value as RowAction)}>
                    {r.actions.map((a) => <option key={a} value={a} disabled={a === 'review'}>{ACTION_LABEL[a]}</option>)}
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
