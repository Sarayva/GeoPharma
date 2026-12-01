import { useState, type ReactNode } from 'react'
import { errorMessage } from '../../utils/text'
import { Dialog } from './Dialog'

interface Props {
  title: string
  children: ReactNode
  confirmLabel: string
  danger?: boolean
  /** Quando informado, exige marcar a caixa antes de confirmar. */
  acknowledge?: string
  onConfirm: () => Promise<void> | void
  onClose: () => void
}

export function ConfirmDialog({ title, children, confirmLabel, danger, acknowledge, onConfirm, onClose }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [checked, setChecked] = useState(false)
  const confirm = async () => {
    setBusy(true)
    try {
      await onConfirm()
      onClose()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }
  return (
    <Dialog title={title} onClose={onClose}>
      {children}
      {acknowledge && (
        <label className="check">
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
          {acknowledge}
        </label>
      )}
      {error && <p className="notice error" role="alert">{error}</p>}
      <div className="actions end">
        <button onClick={onClose}>Cancelar</button>
        <button className={danger ? 'danger' : 'primary'} disabled={busy || (!!acknowledge && !checked)} onClick={confirm}>
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  )
}
