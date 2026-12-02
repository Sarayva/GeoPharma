import type { Establishment, EstablishmentType } from '../../types/establishment'
import { isUnlocated } from '../../utils/establishment'
import { formatNumber, plural } from '../../utils/text'
import { TypeMark } from '../Common/TypeMark'

export type LayerVisibility = Record<EstablishmentType | 'BRICKS', boolean>

interface Props {
  filtered: Establishment[]
  visible: LayerVisibility
  onChange: (v: LayerVisibility) => void
  /** Quantidade de bricks; null enquanto carregam ou se falharem. */
  brickCount: number | null
}

const LAYERS: EstablishmentType[] = ['OWN', 'COMPETITOR']
const NAMES = { OWN: 'Rede própria', COMPETITOR: 'Concorrentes' }

/** Camadas, legenda e contagens do resultado filtrado. */
export function LayerControl({ filtered, visible, onChange, brickCount }: Props) {
  const located = filtered.filter((e) => !isUnlocated(e))
  const missing = filtered.length - located.length
  return (
    <fieldset className="layers">
      <legend>Camadas</legend>
      {LAYERS.map((t) => (
        <label key={t} className="check">
          <input type="checkbox" checked={visible[t]} onChange={(e) => onChange({ ...visible, [t]: e.target.checked })} />
          <TypeMark type={t} label={false} />
          <span>{NAMES[t]}</span>
          <b>{formatNumber(located.filter((e) => e.type === t).length)}</b>
        </label>
      ))}
      {brickCount !== null && (
        <label className="check">
          <input type="checkbox" checked={visible.BRICKS} onChange={(e) => onChange({ ...visible, BRICKS: e.target.checked })} />
          <span className="brick-swatch" aria-hidden="true" />
          <span>Bricks</span>
          <b>{formatNumber(brickCount)}</b>
        </label>
      )}
      {missing > 0 && (
        <a href="#/lojas?sem-local">{plural(missing, 'registro', 'registros')} sem localização</a>
      )}
    </fieldset>
  )
}
