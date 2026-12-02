import { LOCATION_LABEL, TYPE_LABEL } from '../../constants/establishment'
import { formatCnpj, formatZip } from '../../services/validation/normalize'
import type { Issue } from '../../services/validation/rules'
import type { Establishment } from '../../types/establishment'
import { formatPosition, getPosition, isValidPosition } from '../../utils/coordinates'
import { displayAddress, isActive } from '../../utils/establishment'
import { formatDate, formatDateTime } from '../../utils/text'
import { IssueBadge, IssueList } from '../Common/IssueList'
import { BrandMark } from '../Common/BrandMark'

interface Props {
  item: Establishment
  /** Texto já resolvido a partir das coordenadas atuais. */
  brick: string
  issues: Issue[]
}

function coordinatesText(item: Establishment): string {
  const position = getPosition(item)
  if (position) return formatPosition(position)
  if (isValidPosition(item.latitude, item.longitude))
    return `${formatPosition({ latitude: item.latitude!, longitude: item.longitude! })} (fora do mapa)`
  return 'Sem localização'
}

export function EstablishmentDetails({ item, brick, issues }: Props) {
  const rows: [string, string][] = [
    ['Código', formatCnpj(item.externalCode)],
    ['Bandeira', item.brand],
    ['Categoria', item.category],
    ['Endereço', displayAddress(item)],
    ['Município', [item.city, item.state].filter(Boolean).join(' - ')],
    ['CEP', formatZip(item.zipCode)],
    ['Brick', brick],
    ['Coordenadas', coordinatesText(item)],
    ['Origem da localização', item.locationSource ? LOCATION_LABEL[item.locationSource] : ''],
    ['Posição confirmada', item.locationConfirmedAt ? `Posição confirmada em ${formatDate(item.locationConfirmedAt)}` : ''],
    ['Observações', item.notes],
    ['Atualizado em', formatDateTime(item.updatedAt)],
  ]
  return (
    <div className="details">
      <span className="type-mark"><BrandMark item={item} size={18} />{TYPE_LABEL[item.type]}</span>
      <h2>{item.name} {!isActive(item) && <span className="badge muted-badge">Inativo</span>} <IssueBadge issues={issues} /></h2>
      {!isActive(item) && <p className="muted">Inativo: não aparece no mapa nem nas contagens.</p>}
      {issues.length > 0 && (
        <div className="pendencies">
          <IssueList issues={issues} />
        </div>
      )}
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
