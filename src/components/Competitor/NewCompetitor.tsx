import { EMPTY_DATA } from '../../constants/establishment'
import { createEstablishment } from '../../services/storage/establishments'
import type { Establishment, EstablishmentData, Position } from '../../types/establishment'
import { competitorKey } from '../../utils/establishment'
import { useState } from 'react'
import { ConfirmDialog } from '../Common/ConfirmDialog'
import { EstablishmentForm } from '../Store/EstablishmentForm'

interface Props {
  items: Establishment[]
  brands: string[]
  position: Position
  onPosition: (p: Position | null) => void
  onSaved: (id: string) => void
  onCancel: () => void
}

/** Cadastro a partir do mapa, com aviso de possível duplicidade antes de gravar. */
export function NewCompetitor({ items, brands, position, onPosition, onSaved, onCancel }: Props) {
  const [initial] = useState<EstablishmentData>(() => ({ ...EMPTY_DATA, ...position, locationSource: 'MANUAL', locationConfirmedAt: new Date().toISOString() }))
  const [duplicate, setDuplicate] = useState<EstablishmentData | null>(null)

  const save = async (data: EstablishmentData) => onSaved((await createEstablishment(data)).id)
  const submit = async (data: EstablishmentData) => {
    const key = competitorKey(data)
    if (items.some((e) => e.type === 'COMPETITOR' && competitorKey(e) === key)) {
      setDuplicate(data)
      throw new Error('Já existe um concorrente com o mesmo nome, endereço e município.')
    }
    await save(data)
  }
  return (
    <>
      <h2>Novo concorrente</h2>
      <p className="muted">Clique no mapa ou arraste o marcador para ajustar a posição. Esc cancela.</p>
      <EstablishmentForm initial={initial} picked={position} brands={brands} submitLabel="Cadastrar"
        onPosition={onPosition} onSubmit={submit} onCancel={onCancel} />
      {duplicate && (
        <ConfirmDialog title="Possível duplicidade" confirmLabel="Cadastrar mesmo assim"
          onConfirm={() => save(duplicate)} onClose={() => setDuplicate(null)}>
          <p>Já existe um concorrente com o mesmo nome, endereço e município. Cadastrar outro registro?</p>
        </ConfirmDialog>
      )}
    </>
  )
}
