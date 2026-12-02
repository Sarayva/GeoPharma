import { useBrandIcons } from '../../hooks/useBrandIcons'
import { brandKey, brandName } from '../../services/icons/brandIcons'
import type { Establishment } from '../../types/establishment'

/** Ícone da rede do estabelecimento (o mesmo do mapa), para listas e detalhes. */
export function BrandMark({ item, size = 20 }: { item: Pick<Establishment, 'type' | 'brand'>; size?: number }) {
  const { markUrl } = useBrandIcons()
  return <img className="brand-mark" src={markUrl(item.type, brandKey(item), brandName(item))} width={size} height={size} alt="" title={brandName(item)} />
}
