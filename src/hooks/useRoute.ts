import { useMemo, useSyncExternalStore } from 'react'

export type PageId = 'dashboard' | 'mapa' | 'lojas' | 'concorrencia' | 'vendas' | 'importacoes'
const PAGES: PageId[] = ['dashboard', 'mapa', 'lojas', 'concorrencia', 'vendas', 'importacoes']

const subscribe = (cb: () => void) => {
  addEventListener('hashchange', cb)
  return () => removeEventListener('hashchange', cb)
}

/** Rotas por hash: funcionam em qualquer servidor estático, sem configuração. */
export function useRoute() {
  const hash = useSyncExternalStore(subscribe, () => location.hash)
  return useMemo(() => {
    const [path, query = ''] = hash.replace(/^#\/?/, '').split('?')
    return { page: PAGES.find((p) => p === path) ?? ('dashboard' as const), params: new URLSearchParams(query) }
  }, [hash])
}
