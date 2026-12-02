import { useState } from 'react'
import { deleteEstablishment, setActive } from '../../services/storage/establishments'
import type { Establishment } from '../../types/establishment'
import { isActive } from '../../utils/establishment'
import { errorMessage } from '../../utils/text'
import { Dialog } from '../Common/Dialog'

interface Props {
  item: Establishment
  onClose: () => void
}

/** Exclusão definitiva, com a inativação oferecida como alternativa reversível. */
export function DeleteDialog({ item, onClose }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = (task: () => Promise<void>) => async () => {
    setBusy(true)
    try {
      await task()
      onClose()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }
  return (
    <Dialog title="Excluir estabelecimento" onClose={onClose}>
      <p><strong>{item.name}</strong> será removido deste navegador. Essa ação não pode ser desfeita.</p>
      {isActive(item) && (
        <p className="muted">
          Se a loja só fechou ou deixou de interessar, prefira <strong>Inativar</strong>: ela sai do mapa e das
          contagens, mas continua no histórico, no backup e na exportação.
        </p>
      )}
      {error && <p className="notice error" role="alert">{error}</p>}
      <div className="actions end">
        <button onClick={onClose}>Cancelar</button>
        {isActive(item) && <button disabled={busy} onClick={run(() => setActive(item.id, false))}>Inativar</button>}
        <button className="danger" disabled={busy} onClick={run(() => deleteEstablishment(item.id))}>Excluir</button>
      </div>
    </Dialog>
  )
}
