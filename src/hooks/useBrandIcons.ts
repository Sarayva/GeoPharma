import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { setBrandSource } from '../components/Map/markerImages'
import { brandKey, brandName, drawBrandMarker, loadLogo, resolveIcon, type BrandIcon, type BrandIcons } from '../services/icons/brandIcons'
import { getBrandIcons } from '../services/storage/brandIcons'
import type { Establishment, EstablishmentType } from '../types/establishment'

const EMPTY: BrandIcons = {}

function hash(text: string): string {
  let h = 0
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

export interface BrandIconsValue {
  icons: BrandIcons
  /** Ícone efetivo (personalizado ou automático) de um estabelecimento. */
  iconOf: (e: Pick<Establishment, 'type' | 'brand'>) => BrandIcon
  /** Id da imagem do marcador no mapa; muda quando o ícone da rede muda. */
  markerId: (e: Pick<Establishment, 'type' | 'brand'>) => string
  /** Imagem (data URL) do marcador, para legendas e listas. */
  markUrl: (type: EstablishmentType, key: string, name: string) => string
}

/** Ícones das redes gravados, com os logotipos já decodificados para o desenho. */
export function useBrandIconsSource(): BrandIconsValue {
  const icons = useLiveQuery(getBrandIcons, []) ?? EMPTY
  const [logos, setLogos] = useState<Map<string, HTMLImageElement>>(new Map())

  useEffect(() => {
    let active = true
    const withLogo = Object.entries(icons).filter(([, i]) => i.logo)
    Promise.all(withLogo.map(async ([k, i]) => [k, await loadLogo(i.logo!).catch(() => null)] as const)).then((list) => {
      if (!active) return
      setLogos(new Map(list.filter((x): x is [string, HTMLImageElement] => x[1] !== null)))
    })
    return () => { active = false }
  }, [icons])

  return useMemo(() => {
    // Só quando os logotipos estão prontos a versão muda; até lá o mapa usa a anterior.
    const ready = Object.entries(icons).every(([k, i]) => !i.logo || logos.has(k))
    const rev = ready ? hash(JSON.stringify(icons)) : 'loading'
    const logoOf = (k: string) => (icons[k]?.logo ? (logos.get(k) ?? null) : null)
    setBrandSource({ icons, logoOf })
    const cache = new Map<string, string>()
    return {
      icons,
      iconOf: (e) => resolveIcon(icons, brandKey(e), brandName(e)),
      markerId: (e) => `b|${rev}|${e.type}|${brandKey(e)}`,
      markUrl: (type, key, name) => {
        const id = `${type}|${key}`
        let url = cache.get(id)
        if (!url) cache.set(id, (url = drawBrandMarker(type, resolveIcon(icons, key, name), logoOf(key)).toDataURL()))
        return url
      },
    }
  }, [icons, logos])
}

export const BrandIconsContext = createContext<BrandIconsValue | null>(null)

export function useBrandIcons(): BrandIconsValue {
  const value = useContext(BrandIconsContext)
  if (!value) throw new Error('BrandIconsContext ausente.')
  return value
}
