import { sanitizeIcons, type BrandIcon, type BrandIcons } from '../icons/brandIcons'
import { db } from './db'
import { touchLastChange } from './settings'

export const BRAND_ICONS_KEY = 'brandIcons'

export async function getBrandIcons(): Promise<BrandIcons> {
  return sanitizeIcons((await db.settings.get(BRAND_ICONS_KEY))?.value)
}

/** Grava o ícone de uma rede; null volta ao automático. */
export function setBrandIcon(key: string, icon: BrandIcon | null): Promise<void> {
  return db.transaction('rw', db.settings, async () => {
    const icons = { ...(await getBrandIcons()) }
    if (icon) icons[key] = icon
    else delete icons[key]
    await db.settings.put({ key: BRAND_ICONS_KEY, value: icons })
    await touchLastChange()
  })
}
