import type { Establishment, EstablishmentType } from '../../types/establishment'
import { isUnlocated } from '../../utils/establishment'
import { formatNumber, plural } from '../../utils/text'
import { brandKey, brandName } from '../../services/icons/brandIcons'
import { compareText } from '../../utils/text'
import { BrandMark } from '../Common/BrandMark'

export type LayerVisibility = Record<EstablishmentType | 'BRICKS', boolean>

interface Props {
  filtered: Establishment[]
  visible: LayerVisibility
  onChange: (v: LayerVisibility) => void
  /** Quantidade de bricks; null enquanto carregam ou se falharem. */
  brickCount: number | null
  onEditIcons: () => void
  /** Redes de concorrentes escondidas no mapa. */
  hiddenBrands: Set<string>
  onHiddenBrands: (s: Set<string>) => void
}

const LAYERS: EstablishmentType[] = ['OWN', 'COMPETITOR']
const NAMES = { OWN: 'Rede própria', COMPETITOR: 'Concorrentes' }

/** Camadas, legenda e contagens do resultado filtrado. */
export function LayerControl({ filtered, visible, onChange, brickCount, onEditIcons, hiddenBrands, onHiddenBrands }: Props) {
  const located = filtered.filter((e) => !isUnlocated(e))
  const missing = filtered.length - located.length
  // Legenda por rede dos concorrentes visíveis, da maior para a menor.
  const brands = new Map<string, { sample: Establishment; count: number }>()
  for (const e of located)
    if (e.type === 'COMPETITOR') {
      const b = brands.get(brandKey(e)) ?? { sample: e, count: 0 }
      b.count++
      brands.set(brandKey(e), b)
    }
  const legend = [...brands.values()].sort((a, b) => b.count - a.count || compareText(brandName(a.sample), brandName(b.sample)))
  const toggleBrand = (key: string, show: boolean) => {
    const next = new Set(hiddenBrands)
    if (show) next.delete(key)
    else next.add(key)
    onHiddenBrands(next)
  }
  const shownCount = legend.filter(({ sample }) => !hiddenBrands.has(brandKey(sample))).length
  return (
    <fieldset className="layers">
      <legend>Camadas</legend>
      {LAYERS.map((t) => (
        <label key={t} className="check">
          <input type="checkbox" checked={visible[t]} onChange={(e) => onChange({ ...visible, [t]: e.target.checked })} />
          <BrandMark item={{ type: t, brand: '' }} size={18} />
          <span>{NAMES[t]}</span>
          <b>{formatNumber(located.filter((e) => e.type === t).length)}</b>
        </label>
      ))}
      {visible.COMPETITOR && legend.length > 0 && (
        <div className="brand-legend">
          {legend.map(({ sample, count }) => {
            const key = brandKey(sample)
            return (
              <label key={key} className="check">
                <input type="checkbox" checked={!hiddenBrands.has(key)} onChange={(e) => toggleBrand(key, e.target.checked)} />
                <BrandMark item={sample} size={16} /><span>{brandName(sample)}</span><b>{formatNumber(count)}</b>
              </label>
            )
          })}
          {legend.length > 1 && (
            <span className="brand-toggles">
              <button className="link" disabled={shownCount === legend.length} onClick={() => onHiddenBrands(new Set())}>Todas</button>
              <button className="link" disabled={shownCount === 0} onClick={() => onHiddenBrands(new Set(legend.map(({ sample }) => brandKey(sample))))}>Nenhuma</button>
            </span>
          )}
        </div>
      )}
      <button className="link" onClick={onEditIcons}>Personalizar ícones das redes</button>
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
