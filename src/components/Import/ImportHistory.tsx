import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { TYPE_LABEL } from '../../constants/establishment'
import { db } from '../../services/storage/db'
import { changeImportType, editedAfter, recordsOfImport, undoImport } from '../../services/storage/imports'
import type { Establishment, EstablishmentType, ImportRecord } from '../../types/establishment'
import { formatDateTime, plural } from '../../utils/text'
import { ConfirmDialog } from '../Common/ConfirmDialog'

type Action = { kind: 'type'; to: EstablishmentType } | { kind: 'undo' }

const typeLabel = (r: ImportRecord) => (r.type === 'SALES' ? 'Vendas' : TYPE_LABEL[r.type])

/** Histórico das importações, com correção do tipo e desfazer. */
export function ImportHistory({ items }: { items: Establishment[] }) {
  const list = useLiveQuery(() => db.imports.orderBy('importedAt').reverse().limit(20).toArray(), [])
  const [pending, setPending] = useState<{ meta: ImportRecord; action: Action } | null>(null)
  const [message, setMessage] = useState('')
  if (!list?.length) return null

  const found = pending ? recordsOfImport(pending.meta, items) : []
  const edited = editedAfter(found).length
  const target = pending?.action.kind === 'type' ? TYPE_LABEL[pending.action.to] : ''

  const confirm = async () => {
    if (!pending) return
    const { meta, action } = pending
    if (action.kind === 'type') {
      const n = await changeImportType(meta, action.to)
      setMessage(`${plural(n, 'registro agora é', 'registros agora são')} ${TYPE_LABEL[action.to]} (${meta.fileName}).`)
    } else {
      const n = await undoImport(meta)
      setMessage(`Importação desfeita: ${plural(n, meta.type === 'SALES' ? 'linha de vendas apagada' : 'registro apagado', meta.type === 'SALES' ? 'linhas de vendas apagadas' : 'registros apagados')} (${meta.fileName}).`)
    }
  }

  return (
    <section className="card">
      <h2>Últimas importações</h2>
      <p className="muted">Importou com o tipo errado? Use "Mudar para…" para corrigir o que a importação criou, ou "Desfazer" para apagar.</p>
      {message && <p className="notice success" role="status">{message}</p>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Data</th><th>Arquivo</th><th>Aba</th><th>Tipo</th><th>Criados</th><th>Atualizados</th><th>Ignorados</th><th>Ações</th></tr></thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id} className={r.undoneAt ? 'inactive' : undefined}>
                <td className="nowrap">{formatDateTime(r.importedAt)}</td>
                <td>{r.fileName}</td>
                <td>{r.sheetName}</td>
                <td>
                  {typeLabel(r)}
                  {r.originalType && <small className="muted block">importado como {TYPE_LABEL[r.originalType]}</small>}
                </td>
                <td>{r.created}</td><td>{r.updated}</td><td>{r.skipped}</td>
                <td className="nowrap">
                  {r.undoneAt ? <span className="muted">Desfeita em {formatDateTime(r.undoneAt)}</span> : (
                    <>
                      {r.type !== 'SALES' && (
                        <button className="link" onClick={() => setPending({ meta: r, action: { kind: 'type', to: r.type === 'OWN' ? 'COMPETITOR' : 'OWN' } })}>
                          Mudar para {r.type === 'OWN' ? 'Concorrente' : 'Loja própria'}
                        </button>
                      )}
                      <button className="link danger-text" onClick={() => setPending({ meta: r, action: { kind: 'undo' } })}>Desfazer</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pending && pending.action.kind === 'type' && (
        <ConfirmDialog title={`Mudar para ${target}`} confirmLabel={`Mudar ${plural(found.length, 'registro', 'registros')}`}
          onConfirm={confirm} onClose={() => setPending(null)}>
          <p><strong>{pending.meta.fileName}</strong>, importado em {formatDateTime(pending.meta.importedAt)}.</p>
          {found.length ? (
            <>
              <p>{plural(found.length, 'registro criado', 'registros criados')} por esta importação {found.length === 1 ? 'passará' : 'passarão'} a ser <strong>{target}</strong>. Nome, endereço, coordenadas e demais dados são mantidos.</p>
              {found.length !== pending.meta.created && <p className="notice warning">A importação criou {pending.meta.created}; encontrei {found.length} (os demais podem ter sido excluídos).</p>}
              {pending.meta.updated > 0 && <p className="muted">Os {pending.meta.updated} registros que a importação só atualizou não mudam.</p>}
            </>
          ) : <p className="notice warning">Não encontrei os registros desta importação. Eles podem ter sido excluídos.</p>}
        </ConfirmDialog>
      )}

      {pending && pending.action.kind === 'undo' && (
        <ConfirmDialog title="Desfazer importação" danger confirmLabel="Desfazer"
          acknowledge="Entendo que estes dados serão apagados."
          onConfirm={confirm} onClose={() => setPending(null)}>
          <p><strong>{pending.meta.fileName}</strong>, importado em {formatDateTime(pending.meta.importedAt)}.</p>
          {pending.meta.type === 'SALES' ? (
            <p>As linhas de vendas trazidas por esta importação serão apagadas. Se ela substituiu meses já gravados, os valores anteriores não voltam: importe de novo o arquivo correto.</p>
          ) : (
            <>
              <p>{plural(found.length, 'registro criado', 'registros criados')} por esta importação {found.length === 1 ? 'será apagado' : 'serão apagados'}.</p>
              {edited > 0 && <p className="notice warning">{plural(edited, 'deles foi editado', 'deles foram editados')} depois da importação; as edições também serão perdidas.</p>}
              {pending.meta.updated > 0 && <p className="muted">Os {pending.meta.updated} registros que a importação só atualizou continuam como estão.</p>}
            </>
          )}
        </ConfirmDialog>
      )}
    </section>
  )
}
