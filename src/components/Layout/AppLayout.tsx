import type { ReactNode } from 'react'
import type { PageId } from '../../hooks/useRoute'
import type { Theme } from '../../hooks/useTheme'
import { Icon } from '../Common/Icon'
import { Sidebar } from '../Sidebar/Sidebar'
import { VersionNotes } from './VersionNotes'

interface Props {
  page: PageId
  theme: Theme
  onToggleTheme: () => void
  children: ReactNode
}

export function AppLayout({ page, theme, onToggleTheme, children }: Props) {
  const label = theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'
  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#/dashboard">
          <img src="./favicon.svg" alt="" width="26" height="26" />
          GeoPharma
        </a>
        <span className="org">Rede de Farmácias São Paulo</span>
        <VersionNotes />
        <button className="icon-button" onClick={onToggleTheme} aria-label={label} title={label}>
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
        </button>
      </header>
      <Sidebar page={page} />
      <main>{children}</main>
    </div>
  )
}
