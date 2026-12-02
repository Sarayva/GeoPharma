/**
 * Gera public/data/bricks_fsp.geojson a partir do KML de bricks da IQVIA.
 * Roda uma vez, fora do app: npm run build:bricks
 *
 * A simplificação preserva a topologia: a geometria vira uma topologia (topojson), em que
 * cada divisa entre dois bricks é um único trecho ("arco"). Cada arco é simplificado uma
 * única vez (Douglas-Peucker), então os vizinhos continuam encaixados, sem frestas nem
 * sobreposições.
 */
import { readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DOMParser } from '@xmldom/xmldom'
import { kml } from '@tmcw/togeojson'
import { topology } from 'topojson-server'
import { feature } from 'topojson-client'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const INPUT = resolve(ROOT, 'data-raw/Regiao_Sul_Brick_RPE.KML')
const OUTPUT = resolve(ROOT, 'public/data/bricks_fsp.geojson')
const SELECTION = resolve(ROOT, 'scripts/bricks-selecionados.json')
const TOLERANCE = 0.0005 // graus (~50 m)
const DECIMALS = 5

/** Lê os pares <td>campo</td><td>valor</td> da tabela HTML da description. */
function readFields(description = '') {
  // O togeojson entrega descrições HTML como { '@type': 'html', value }.
  const html = typeof description === 'object' ? (description?.value ?? '') : String(description)
  const cells = [...html.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => m[1].replace(/<[^>]+>/g, '').trim())
  const fields = {}
  for (let i = 0; i + 1 < cells.length; i += 2) fields[cells[i]] = cells[i + 1]
  return fields
}

const SMALL_WORDS = new Set(['de', 'da', 'do', 'das', 'dos', 'e'])

/** "PR_CAMPO_ MOURAO" -> "Campo Mourao" */
function friendlyLabel(name, uf) {
  return name
    .replace(new RegExp(`^${uf}_`, 'i'), '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .split(' ')
    .map((w, i) => (i > 0 && SMALL_WORDS.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ')
}

function segmentDistance([px, py], [ax, ay], [bx, by]) {
  const dx = bx - ax
  const dy = by - ay
  const len = dx * dx + dy * dy
  const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

/** Douglas-Peucker; mantém sempre o primeiro e o último ponto. */
function douglasPeucker(points, tolerance) {
  if (points.length <= 2) return points
  const keep = new Uint8Array(points.length)
  keep[0] = keep[points.length - 1] = 1
  const stack = [[0, points.length - 1]]
  while (stack.length) {
    const [first, last] = stack.pop()
    let max = 0
    let index = -1
    for (let i = first + 1; i < last; i++) {
      const d = segmentDistance(points[i], points[first], points[last])
      if (d > max) [max, index] = [d, i]
    }
    if (max > tolerance) {
      keep[index] = 1
      stack.push([first, index], [index, last])
    }
  }
  return points.filter((_, i) => keep[i])
}

const samePoint = (a, b) => a[0] === b[0] && a[1] === b[1]

/** Arco fechado (anel inteiro): divide no ponto mais distante para não colapsar. */
function simplifyArc(arc) {
  if (arc.length > 3 && samePoint(arc[0], arc[arc.length - 1])) {
    let far = 1
    let max = 0
    arc.forEach((p, i) => {
      const d = Math.hypot(p[0] - arc[0][0], p[1] - arc[0][1])
      if (d > max) [max, far] = [d, i]
    })
    const result = [...douglasPeucker(arc.slice(0, far + 1), TOLERANCE).slice(0, -1), ...douglasPeucker(arc.slice(far), TOLERANCE)]
    return result.length >= 4 ? result : arc
  }
  return douglasPeucker(arc, TOLERANCE)
}

const round = (n) => Math.round(n * 10 ** DECIMALS) / 10 ** DECIMALS

function roundArc(arc) {
  const out = []
  for (const [x, y] of arc) {
    const p = [round(x), round(y)]
    if (!out.length || !samePoint(out[out.length - 1], p)) out.push(p)
  }
  return out
}

const countVertices = (geometry) =>
  (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates).flat().reduce((n, ring) => n + ring.length, 0)

/** Área com sinal (fórmula do laço); anel válido precisa de 4+ pontos e área > 0. */
function ringArea(ring) {
  let area = 0
  for (let i = 0; i < ring.length - 1; i++) area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
  return Math.abs(area / 2)
}

// Descarta a altitude (z) do KML.
const strip = (c) => (typeof c[0] === 'number' ? c.slice(0, 2) : c.map(strip))

/**
 * Normaliza para Polygon/MultiPolygon. Bricks com várias partes chegam do KML como
 * GeometryCollection (MultiGeometry) de polígonos.
 */
function toArea(geometry, code) {
  const parts = geometry.type === 'GeometryCollection' ? geometry.geometries : [geometry]
  const polygons = []
  for (const g of parts) {
    if (g.type === 'Polygon') polygons.push(strip(g.coordinates))
    else if (g.type === 'MultiPolygon') polygons.push(...strip(g.coordinates))
    else throw new Error(`Brick ${code}: geometria ${g.type} não suportada.`)
  }
  if (!polygons.length) throw new Error(`Brick ${code}: sem polígonos.`)
  return polygons.length === 1 ? { type: 'Polygon', coordinates: polygons[0] } : { type: 'MultiPolygon', coordinates: polygons }
}

// 1. Leitura do KML
const { codigos } = JSON.parse(readFileSync(SELECTION, 'utf8'))
const wanted = new Set(codigos.map(String))
console.log(`Lendo ${INPUT} ...`)
// O arquivo da IQVIA começa com BOM, que o parser de XML recusa.
const doc = new DOMParser().parseFromString(readFileSync(INPUT, 'utf8').replace(/^﻿/, ''), 'text/xml')
const all = kml(doc).features

// 2. Seleção e normalização
const selected = []
for (const f of all) {
  const fields = readFields(f.properties?.description)
  const code = String(fields.CODFINAL_BRICK ?? '').trim()
  if (!wanted.has(code) || !f.geometry) continue
  const name = (fields.DESFINAL_BRICK ?? '').trim()
  const uf = (fields.coduf ?? '').trim()
  selected.push({
    type: 'Feature',
    properties: { code, name, label: friendlyLabel(name, uf), uf },
    geometry: toArea(f.geometry, code),
  })
}
const found = new Set(selected.map((f) => f.properties.code))
const missing = [...wanted].filter((c) => !found.has(c))
if (missing.length) throw new Error(`Bricks não encontrados no KML: ${missing.join(', ')}`)
if (selected.length !== found.size) throw new Error('Há códigos de brick repetidos no KML.')
const verticesBefore = selected.reduce((n, f) => n + countVertices(f.geometry), 0)

// 3 e 4. Simplificação topológica e arredondamento
const topo = topology({ bricks: { type: 'FeatureCollection', features: selected } })
topo.arcs = topo.arcs.map((arc) => roundArc(simplifyArc(arc)))
const result = feature(topo, topo.objects.bricks)
result.features.sort((a, b) => a.properties.code.localeCompare(b.properties.code))

// Partes menores que a tolerância (ilhotas, furos minúsculos) podem colapsar ao simplificar:
// são descartadas com aviso. Se o brick inteiro colapsar, é erro.
const validRing = (ring) => ring.length >= 4 && ringArea(ring) > 0
for (const f of result.features) {
  const before = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  const polygons = before.filter((p) => validRing(p[0])).map((p) => [p[0], ...p.slice(1).filter(validRing)])
  if (!polygons.length) throw new Error(`Brick ${f.properties.code}: geometria colapsou ao simplificar.`)
  const parts = before.length - polygons.length
  const holes = before.flat().length - polygons.flat().length - parts
  if (parts || holes)
    console.warn(`Aviso: brick ${f.properties.code}: descartados ${parts} parte(s) e ${holes} furo(s) menores que ~50 m.`)
  f.geometry = polygons.length === 1 ? { type: 'Polygon', coordinates: polygons[0] } : { type: 'MultiPolygon', coordinates: polygons }
}
const verticesAfter = result.features.reduce((n, f) => n + countVertices(f.geometry), 0)

// 5. Gravação
mkdirSync(dirname(OUTPUT), { recursive: true })
writeFileSync(OUTPUT, JSON.stringify({ type: 'FeatureCollection', features: result.features }))

// 6. Resumo
const kb = (statSync(OUTPUT).size / 1024).toFixed(1)
console.log(`Bricks: ${result.features.length}`)
for (const f of result.features) console.log(`  ${f.properties.code}  ${f.properties.label}`)
console.log(`Vértices: ${verticesBefore.toLocaleString('pt-BR')} -> ${verticesAfter.toLocaleString('pt-BR')}`)
console.log(`Arquivo: ${OUTPUT} (${kb} KB)`)
