import { LOCATION_LABEL } from '../../constants/establishment'
import type { Establishment } from '../../types/establishment'
import { formatPosition, getPosition } from '../../utils/coordinates'
import { displayAddress } from '../../utils/establishment'
import { formatDateTime } from '../../utils/text'
import { TypeMark } from '../Common/TypeMark'

/** `brick`: texto já resolvido a partir das coordenadas atuais. */
export function EstablishmentDetails({ item, brick }: { item: Establishment; brick: string }) {
  const position = getPosition(item)
  const rows: [string, string][] = [
    ['Código', item.externalCode],
    ['Bandeira', item.brand],
    ['Categoria', item.category],
    ['Endereço', displayAddress(item)],
    ['Município', [item.city, item.state].filter(Boolean).join(' - ')],
    ['CEP', item.zipCode],
    ['Brick', brick],
    ['Coordenadas', position ? formatPosition(position) : 'Sem localização'],
    ['Origem da localização', item.locationSource ? LOCATION_LABEL[item.locationSource] : ''],
    ['Observações', item.notes],
    ['Atualizado em', formatDateTime(item.updatedAt)],
  ]
  return (
    <div className="details">
      <TypeMark type={item.type} />
      <h2>{item.name}</h2>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v || '—'}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
