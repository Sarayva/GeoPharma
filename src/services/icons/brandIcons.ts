/**
 * Ícone de cada rede no mapa: cor + sigla, ou logotipo. A forma continua dizendo o tipo
 * (loja própria redonda, concorrente em losango), com ou sem logotipo.
 */
import type { Establishment, EstablishmentType } from '../../types/establishment'
import { normalize } from '../../utils/text'

export interface BrandIcon {
  /** Cor do marcador (#rrggbb). */
  color: string
  /** Até 3 caracteres no centro do marcador; vazio = símbolo padrão (cruz ou ponto). */
  label: string
  /** PNG em data URL (96 × 96), quando a rede tem logotipo. */
  logo?: string
}

/** Escolhas gravadas, por chave da rede. */
export type BrandIcons = Record<string, BrandIcon>

/** Todas as lojas próprias formam uma rede só (FSP), qualquer que seja a bandeira cadastrada. */
export const OWN_KEY = '#own'
export const NO_BRAND_KEY = '#sem-bandeira'
export const OWN_NAME = 'FSP (lojas próprias)'

export const brandKey = (e: Pick<Establishment, 'type' | 'brand'>) =>
  e.type === 'OWN' ? OWN_KEY : normalize(e.brand) || NO_BRAND_KEY

export const brandName = (e: Pick<Establishment, 'type' | 'brand'>) =>
  e.type === 'OWN' ? OWN_NAME : e.brand.trim() || 'Sem bandeira'

/** Cores automáticas dos concorrentes, escuras o bastante para texto branco por cima. */
const PALETTE = ['#1b64be', '#b3261e', '#6a4ce2', '#a35200', '#0f7f8c', '#b0306a', '#4d6b00', '#7a4a2a', '#3d5a9e', '#8a2be2']
export const OWN_COLOR = '#0b7a66'
export const COMPETITOR_COLOR = '#d9580d'

function hash(text: string): number {
  let h = 0
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h
}

const WORDS_TO_SKIP = new Set(['de', 'da', 'do', 'dos', 'das', 'e', 'farmacia', 'farmacias', 'drogaria', 'drogarias'])

/** "Droga Raia" -> "DR"; "São João" -> "SJ"; "Nissei" -> "NS"; "Pacheco" -> "PC". */
export function defaultLabel(name: string): string {
  const words = normalize(name).split(' ').filter((w) => w && !WORDS_TO_SKIP.has(w))
  if (!words.length) return ''
  if (words.length > 1) return (words[0][0] + words[1][0]).toUpperCase()
  const w = words[0]
  const next = [...w.slice(1)].find((c) => !'aeiou'.includes(c) && c !== w[0]) ?? w[1] ?? ''
  return (w[0] + next).toUpperCase()
}

/** Ícone automático de uma rede ainda não personalizada. */
export function defaultIcon(key: string, name: string): BrandIcon {
  if (key === OWN_KEY) return { color: OWN_COLOR, label: '' }
  if (key === NO_BRAND_KEY) return { color: COMPETITOR_COLOR, label: '' }
  return { color: PALETTE[hash(key) % PALETTE.length], label: defaultLabel(name) }
}

export const resolveIcon = (icons: BrandIcons, key: string, name: string): BrandIcon => icons[key] ?? defaultIcon(key, name)

export const isValidColor = (c: unknown): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)

/** Valida o que veio do armazenamento ou de um backup; entradas inválidas são descartadas. */
export function sanitizeIcons(value: unknown): BrandIcons {
  const out: BrandIcons = {}
  if (typeof value !== 'object' || value === null) return out
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    const icon = v as Partial<BrandIcon> | null
    if (!icon || !isValidColor(icon.color) || typeof icon.label !== 'string') continue
    out[k] = { color: icon.color, label: icon.label.slice(0, 3) }
    if (typeof icon.logo === 'string' && icon.logo.startsWith('data:image/')) out[k].logo = icon.logo
  }
  return out
}

/** Texto branco ou escuro, o que tiver mais contraste com a cor de fundo. */
export function inkFor(color: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255)
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const l = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
  // Ponto em que o contraste com branco e com #16252d se igualam.
  return l > 0.215 ? '#16252d' : '#ffffff'
}

const RATIO = 2
export const MARKER_SIZE = 34

/**
 * Desenha o marcador de uma rede em um canvas (2× para telas de alta densidade).
 * `logo` precisa estar decodificado (ver loadLogo).
 */
export function drawBrandMarker(type: EstablishmentType, icon: BrandIcon, logo: CanvasImageSource | null): HTMLCanvasElement {
  const size = MARKER_SIZE
  const c = size / 2
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size * RATIO
  const ctx = canvas.getContext('2d')!
  ctx.scale(RATIO, RATIO)
  const own = type === 'OWN'
  const shape = () => {
    ctx.beginPath()
    if (own) ctx.arc(c, c, 13, 0, Math.PI * 2)
    else {
      ctx.moveTo(c, c - 15)
      ctx.lineTo(c + 15, c)
      ctx.lineTo(c, c + 15)
      ctx.lineTo(c - 15, c)
      ctx.closePath()
    }
  }
  ctx.shadowColor = 'rgba(0,0,0,.35)'
  ctx.shadowBlur = 4
  ctx.fillStyle = icon.color
  shape()
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.lineWidth = 2
  ctx.strokeStyle = '#fff'
  ctx.stroke()

  if (logo) {
    // Logotipo num disco branco, com a cor da rede em volta (anel ou losango).
    const r = own ? 9.5 : 8
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.arc(c, c, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.save()
    ctx.clip()
    ctx.drawImage(logo, c - r, c - r, r * 2, r * 2)
    ctx.restore()
  } else if (icon.label) {
    ctx.fillStyle = inkFor(icon.color)
    ctx.font = `700 ${icon.label.length > 2 ? 8.5 : 10.5}px "Segoe UI", system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(icon.label.toUpperCase(), c, c + 0.5)
  } else {
    ctx.fillStyle = inkFor(icon.color)
    if (own) {
      ctx.fillRect(c - 1.8, c - 6, 3.6, 12)
      ctx.fillRect(c - 6, c - 1.8, 12, 3.6)
    } else {
      ctx.beginPath()
      ctx.arc(c, c, 3.2, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  return canvas
}

export const MARKER_PIXEL_RATIO = RATIO

/** Decodifica um logotipo (data URL). */
export function loadLogo(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Não foi possível abrir a imagem do logotipo.'))
    img.src = src
  })
}

/**
 * Converte o arquivo enviado (PNG, JPG, SVG, WebP) em PNG 96 × 96 sobre fundo branco,
 * centralizado e sem distorcer. Mantém o armazenamento pequeno.
 */
export async function prepareLogo(file: File): Promise<string> {
  if (!/^image\//.test(file.type) && !/\.(png|jpe?g|svg|webp|gif)$/i.test(file.name)) throw new Error('Use uma imagem PNG, JPG, SVG ou WebP.')
  if (file.size > 5 * 1024 * 1024) throw new Error('A imagem tem mais de 5 MB.')
  const url = URL.createObjectURL(file)
  try {
    const img = await loadLogo(url)
    const out = document.createElement('canvas')
    out.width = out.height = 96
    const ctx = out.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, 96, 96)
    const w = img.naturalWidth || 96
    const h = img.naturalHeight || 96
    const scale = Math.min(84 / w, 84 / h)
    ctx.drawImage(img, (96 - w * scale) / 2, (96 - h * scale) / 2, w * scale, h * scale)
    return out.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(url)
  }
}
