import { useLiveQuery } from 'dexie-react-hooks'
import { TYPE_LABEL } from '../../constants/establishment'
import { db } from '../../services/storage/db'
import { formatDateTime } from '../../utils/text'

export function ImportHistory() {
  const list = useLiveQuery(() => db.imports.orderBy('importedAt').reverse().limit(20).toArray(), [])
  if (!list?.length) return null
  return (
    <section className="card">
      <h2>Últimas importações</h2>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Data</th><th>Arquivo</th><th>Aba</th><th>Tipo</th><th>Criados</th><th>Atualizados</th><th>Ignorados</th></tr></thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id}><td className="nowrap">{formatDateTime(r.importedAt)}</td><td>{r.fileName}</td><td>{r.sheetName}</td><td>{TYPE_LABEL[r.type]}</td><td>{r.created}</td><td>{r.updated}</td><td>{r.skipped}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
