import { TYPE_COLOR } from '../../constants/map'
import { drawBrandMarker, MARKER_PIXEL_RATIO, resolveIcon, type BrandIcons } from '../../services/icons/brandIcons'
import type { EstablishmentType } from '../../types/establishment'

/** Ícones das redes em uso; atualizado por useBrandIcons antes de o mapa pedir as imagens. */
let brandSource: { icons: BrandIcons; logoOf: (key: string) => CanvasImageSource | null } = { icons: {}, logoOf: () => null }
export function setBrandSource(source: typeof brandSource) {
  brandSource = source
}

const RATIO = 2

function canvas(size: number) {
  const c = document.createElement('canvas')
  c.width = c.height = size * RATIO
  const ctx = c.getContext('2d')!
  ctx.scale(RATIO, RATIO)
  return ctx
}

/** Loja própria: círculo com cruz. Concorrente: losango. A forma não depende só da cor. */
function drawPoint(own: boolean): CanvasRenderingContext2D {
  const ctx = canvas(30)
  ctx.lineWidth = 2
  ctx.strokeStyle = '#fff'
  ctx.fillStyle = own ? TYPE_COLOR.OWN : TYPE_COLOR.COMPETITOR
  ctx.shadowColor = 'rgba(0,0,0,.35)'
  ctx.shadowBlur = 4
  ctx.beginPath()
  if (own) ctx.arc(15, 15, 11, 0, Math.PI * 2)
  else {
    ctx.moveTo(15, 4)
    ctx.lineTo(26, 15)
    ctx.lineTo(15, 26)
    ctx.lineTo(4, 15)
    ctx.closePath()
  }
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.stroke()
  ctx.fillStyle = '#fff'
  if (own) {
    ctx.fillRect(13.2, 9, 3.6, 12)
    ctx.fillRect(9, 13.2, 12, 3.6)
  } else {
    ctx.beginPath()
    ctx.arc(15, 15, 3.2, 0, Math.PI * 2)
    ctx.fill()
  }
  return ctx
}

/** Agrupamento: anel proporcional a próprias x concorrentes, com o total no centro. */
function drawCluster(own: number, total: number): CanvasRenderingContext2D {
  const r = total < 10 ? 17 : total < 100 ? 21 : total < 1000 ? 25 : 30
  const size = r * 2 + 6
  const c = size / 2
  const ctx = canvas(size)
  ctx.shadowColor = 'rgba(0,0,0,.35)'
  ctx.shadowBlur = 4
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.arc(c, c, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.shadowColor = 'transparent'
  const start = -Math.PI / 2
  const split = start + (own / total) * Math.PI * 2
  ctx.lineWidth = 6
  const arc = (from: number, to: number, color: string) => {
    if (to <= from) return
    ctx.strokeStyle = color
    ctx.beginPath()
    ctx.arc(c, c, r - 3, from, to)
    ctx.stroke()
  }
  arc(start, split, TYPE_COLOR.OWN)
  arc(split, start + Math.PI * 2, TYPE_COLOR.COMPETITOR)
  ctx.fillStyle = '#16252d'
  ctx.font = `700 ${total < 1000 ? 13 : 12}px "Segoe UI", system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(total < 10_000 ? String(total) : `${Math.round(total / 1000)} mil`, c, c + 0.5)
  return ctx
}

/**
 * Gera a imagem de um marcador pelo id: "b|versão|TIPO|rede" (ícone da rede), "OWN",
 * "COMPETITOR" ou "cluster|próprias|total".
 */
export function createMarkerImage(id: string): { image: ImageData; pixelRatio: number } | null {
  let ctx: CanvasRenderingContext2D
  if (id.startsWith('b|')) {
    const [, , type, ...rest] = id.split('|')
    const key = rest.join('|')
    // A chave já é o nome normalizado: serve para a sigla automática.
    const canvas = drawBrandMarker(type as EstablishmentType, resolveIcon(brandSource.icons, key, key), brandSource.logoOf(key))
    const c = canvas.getContext('2d')!
    return { image: c.getImageData(0, 0, canvas.width, canvas.height), pixelRatio: MARKER_PIXEL_RATIO }
  }
  if (id === 'OWN' || id === 'COMPETITOR') ctx = drawPoint(id === 'OWN')
  else if (id.startsWith('cluster|')) {
    const [, own, total] = id.split('|').map(Number)
    ctx = drawCluster(own, total)
  } else return null
  return { image: ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height), pixelRatio: RATIO }
}
