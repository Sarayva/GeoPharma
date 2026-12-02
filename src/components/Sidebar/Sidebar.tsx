import type { PageId } from '../../hooks/useRoute'
import { Icon, type IconName } from '../Common/Icon'

const ITEMS: { id: PageId; label: string; icon: IconName }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'mapa', label: 'Mapa', icon: 'map' },
  { id: 'lojas', label: 'Lojas', icon: 'store' },
  { id: 'concorrencia', label: 'Concorrência', icon: 'radar' },
  { id: 'vendas', label: 'Vendas', icon: 'chart' },
  { id: 'importacoes', label: 'Importações', icon: 'import' },
]

export function Sidebar({ page }: { page: PageId }) {
  return (
    <nav className="sidebar" aria-label="Principal">
      {ITEMS.map((i) => (
        <a key={i.id} href={`#/${i.id}`} aria-current={i.id === page ? 'page' : undefined}>
          <Icon name={i.icon} />
          <span>{i.label}</span>
        </a>
      ))}
    </nav>
  )
}
