import { useState } from 'react'
import { exportBackup, parseBackup, planMerge, restoreBackup, type Backup } from '../../services/export/backup'
import { exportExcel } from '../../services/export/excelExport'
import type { Establishment } from '../../types/establishment'
import { errorMessage, formatDateTime, formatNumber, plural } from '../../utils/text'
import { ConfirmDialog } from '../Common/ConfirmDialog'

export function BackupPanel({ items }: { items: Establishment[] }) {
  const [backup, setBackup] = useState<Backup | null>(null)
  const [mode, setMode] = useState<'merge' | 'replace'>('merge')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const run = (task: () => Promise<void>) => {
    setError('')
    setMessage('')
    task().catch((e) => setError(errorMessage(e)))
  }
  const plan = backup ? planMerge(items, backup.establishments) : null

  return (
    <section className="card">
      <h2>Exportação e backup</h2>
      <div className="actions">
        <button disabled={!items.length} onClick={() => run(() => exportExcel(items, 'completo'))}>Exportar tudo (Excel)</button>
        <button className="primary" onClick={() => run(exportBackup)}>Gerar backup (JSON)</button>
        <label className="button">
          Restaurar backup
          <input type="file" accept=".json,application/json" className="visually-hidden" data-testid="backup-file"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) run(async () => { const b = parseBackup(await f.text()); setMode('merge'); setBackup(b) })
            }} />
        </label>
      </div>
      <p className="muted">Para exportar só parte dos registros, filtre-os na tela Lojas. O backup inclui estabelecimentos, vendas, ligações filial–loja e histórico de importações.</p>
      {message && <p className="notice success" role="status">{message}</p>}
      {error && <p className="notice error" role="alert">{error}</p>}

      {backup && plan && (
        <ConfirmDialog key={mode} title="Restaurar backup" danger={mode === 'replace'}
          confirmLabel={mode === 'replace' ? 'Substituir tudo' : 'Mesclar'}
          acknowledge={mode === 'replace' ? 'Entendo que os dados atuais serão apagados.' : undefined}
          onConfirm={async () => { await restoreBackup(backup, mode); setMessage('Backup restaurado.') }}
          onClose={() => setBackup(null)}>
          <p>Backup de {formatDateTime(backup.generatedAt)} com {plural(backup.establishments.length, 'estabelecimento', 'estabelecimentos')}{backup.sales ? ` e ${plural(backup.sales.length, 'linha de vendas', 'linhas de vendas')}` : ' (sem vendas: as vendas atuais não mudam)'}.</p>
          <label className="check">
            <input type="radio" name="mode" checked={mode === 'merge'} onChange={() => setMode('merge')} />
            <span><b>Mesclar com os dados atuais.</b> Em registros presentes nos dois, prevalece o mais recente.</span>
          </label>
          <label className="check">
            <input type="radio" name="mode" checked={mode === 'replace'} onChange={() => setMode('replace')} />
            <span><b>Substituir tudo.</b> Apaga os dados atuais e mantém apenas os do backup.</span>
          </label>
          {mode === 'merge' ? (
            <ul>
              <li>{plural(plan.added.length, 'registro será adicionado', 'registros serão adicionados')}</li>
              <li>{plural(plan.updated.length, 'será atualizado', 'serão atualizados')}</li>
              <li>{plural(plan.kept, 'permanecerá como está', 'permanecerão como estão')}</li>
              {plan.conflicts.length > 0 && (
                <li>
                  {plural(plan.conflicts.length, 'não será importado', 'não serão importados')}, pois o código já pertence a outra loja:{' '}
                  {plan.conflicts.slice(0, 5).map((e) => `${e.externalCode} (${e.name})`).join(', ')}{plan.conflicts.length > 5 && '…'}
                </li>
              )}
            </ul>
          ) : (
            <p className="notice warning">{formatNumber(items.length)} registros atuais serão apagados. Gere um backup antes, se necessário.</p>
          )}
        </ConfirmDialog>
      )}
    </section>
  )
}
