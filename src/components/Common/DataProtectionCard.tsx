import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { exportBackup } from '../../services/export/backup'
import { backupStatus, getLastBackup, getLastChange, isPersisted } from '../../services/storage/settings'
import { errorMessage, formatDateTime } from '../../utils/text'

/** Último backup, alerta de backup desatualizado e situação do armazenamento do navegador. */
export function DataProtectionCard({ hasData }: { hasData: boolean }) {
  const dates = useLiveQuery(async () => ({ backup: await getLastBackup(), change: await getLastChange() }), [])
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    isPersisted().then(setPersisted)
  }, [])

  if (!dates) return null
  const status = backupStatus(dates.backup, dates.change, hasData)

  const backupNow = async () => {
    setBusy(true)
    setError('')
    try {
      await exportBackup()
      setPersisted(await isPersisted())
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={status.alert ? 'card protection attention' : 'card protection'} aria-labelledby="protection-title">
      <h2 id="protection-title">Proteção dos dados</h2>
      <dl>
        <div>
          <dt>Último backup</dt>
          <dd data-testid="last-backup">{status.lastBackupAt ? `gerado em ${formatDateTime(status.lastBackupAt)}` : 'Nunca'}</dd>
        </div>
        <div>
          <dt>Última alteração</dt>
          <dd>{status.lastChangeAt ? formatDateTime(status.lastChangeAt) : 'nenhuma'}</dd>
        </div>
        <div>
          <dt>Armazenamento</dt>
          <dd data-testid="storage-status">
            {persisted === true ? 'Protegido' : persisted === false ? 'Pode ser limpo pelo navegador — mantenha backups' : 'Situação desconhecida neste navegador'}
          </dd>
        </div>
      </dl>
      {status.alert && <p className="notice warning" role="status" data-testid="backup-alert">{status.alert} Os dados ficam só neste navegador.</p>}
      {error && <p className="notice error" role="alert">{error}</p>}
      <div className="actions">
        <button className={status.alert ? 'primary' : ''} disabled={busy || !hasData} onClick={backupNow}>Gerar backup agora</button>
        <a className="link" href="#/importacoes">Restaurar ou exportar</a>
      </div>
    </section>
  )
}
