import { deleteEstablishment } from '../../services/storage/establishments'
import type { Establishment } from '../../types/establishment'
import { ConfirmDialog } from '../Common/ConfirmDialog'

interface Props {
  item: Establishment
  onClose: () => void
}

export function DeleteDialog({ item, onClose }: Props) {
  return (
    <ConfirmDialog title="Excluir estabelecimento" confirmLabel="Excluir" danger
      onConfirm={() => deleteEstablishment(item.id)} onClose={onClose}>
      <p><strong>{item.name}</strong> será removido deste navegador. Essa ação não pode ser desfeita.</p>
    </ConfirmDialog>
  )
}
