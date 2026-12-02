import * as XLSX from 'xlsx'
import { describe, expect, it } from 'vitest'
import { EMPTY_DATA } from '../src/constants/establishment'
import { detectHeader, suggestMapping } from '../src/services/excel/columnMapping'
import { openWorkbook, sheetToMatrix } from '../src/services/excel/parseWorkbook'
import { buildImport, mergeRecord, validateRows } from '../src/services/excel/validateImport'
import { parseBackup, planMerge } from '../src/services/export/backup'
import { buildQuery } from '../src/services/geocoding/geocoder'
import { findBrick, parseBricks } from '../src/services/bricks/bricks'
import bricksFile from '../public/data/bricks_fsp.geojson?raw'
import selectionFile from '../scripts/bricks-selecionados.json?raw'
import type { Establishment } from '../src/types/establishment'
import { checkCoordinates } from '../src/utils/coordinates'
import { applyFilters, EMPTY_FILTERS } from '../src/utils/filters'

const make = (p: Partial<Establishment>): Establishment => ({
  ...EMPTY_DATA, id: 'x', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', ...p,
})
const sheet = (...rows: string[][]) => rows.map((cells, i) => ({ rowNumber: i + 2, cells }))
const MAP = { externalCode: 0, name: 1, city: 2, latitude: 3, longitude: 4 }

describe('coordenadas', () => {
  it.each([
    ['-23.55', '-46.63', 'ok'], ['-23,55', '-46,63', 'ok'], ['', '', 'empty'], ['-23.5', '', 'invalid'],
    ['0', '0', 'invalid'], ['-46.63', '-23.55', 'invalid'], ['-23550520', '-46633308', 'invalid'],
    ['abc', '1', 'invalid'], ['48.85', '2.35', 'invalid'],
  ])('%s / %s => %s', (a, b, kind) => expect(checkCoordinates(a, b).kind).toBe(kind))
})

describe('leitura de planilhas', () => {
  const matrix = (wb: XLSX.WorkBook) => sheetToMatrix(wb.Sheets[wb.SheetNames[0]])
  it('CSV com ponto e vírgula, acentos ANSI, zeros e vírgula decimal', () => {
    const bytes = Uint8Array.from('COD;NOME;CIDADE;LAT\n0012;Farm\u00e1cia;S\u00e3o Paulo;-23,5505\n', (c) => c.charCodeAt(0))
    expect(matrix(openWorkbook(bytes.buffer, 'a.csv'))[1].cells).toEqual(['0012', 'Farmácia', 'São Paulo', '-23,5505'])
  })
  it('CSV UTF-8 com BOM e vírgula', () => {
    const b = new TextEncoder().encode('\uFEFFcod,nome\n01,"Ação, Ltda"\n')
    expect(matrix(openWorkbook(b.buffer as ArrayBuffer, 'a.csv')).map((r) => r.cells)).toEqual([['cod', 'nome'], ['01', 'Ação, Ltda']])
  })
  it.each(['xlsx', 'biff8'] as const)('%s: números formatados não perdem precisão nem zeros', (bookType) => {
    const ws = XLSX.utils.aoa_to_sheet([['cod', 'cnpj', 'lat'], [], [7, 12345678000199, -23.550512]])
    ws.A3.z = '0000'
    ws.C3.z = '0.0'
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws)
    const rows = matrix(openWorkbook(XLSX.write(wb, { type: 'array', bookType }), 'a.' + bookType))
    expect(rows[1]).toEqual({ rowNumber: 3, cells: ['0007', '12345678000199', '-23.550512'] })
  })
  it('detecta cabeçalho e o exemplo da especificação', () => {
    const rows = sheet(['Relatório'], ['COD_LOJA', 'NOME_FANTASIA', 'CIDADE', 'UF', 'LAT', 'LONG'])
    expect(detectHeader(rows)).toBe(1)
    expect(suggestMapping(rows[1].cells)).toEqual({ externalCode: 0, name: 1, city: 2, state: 3, latitude: 4, longitude: 5 })
  })
})

describe('validação da importação', () => {
  it('nome ausente bloqueia; falta de coordenada e município não', () => {
    const [a, b] = validateRows(sheet(['1', '', 'X', '', ''], ['2', 'B', '', '', '']), MAP, 'OWN', [])
    expect(a.actions).toEqual(['skip'])
    expect(b.actions[0]).toBe('create')
    expect(b.issues.map((i) => i.message)).toEqual(['Município ausente', 'Sem coordenadas'])
  })
  it('código repetido na planilha e já cadastrado', () => {
    const own = make({ id: 'o', type: 'OWN', externalCode: 'a1', name: 'Velha' })
    const r = validateRows(sheet(['A1', 'N', 'X', '', ''], ['A1', 'M', 'X', '', '']), MAP, 'OWN', [own])
    expect(r[0]).toMatchObject({ actions: ['skip', 'update'], match: { id: 'o' } })
    expect(r[1]).toMatchObject({ actions: ['skip'], duplicate: true })
  })
  it('concorrente duplicado exige decisão, ignorando acentos e caixa', () => {
    const c = make({ id: 'c', name: 'FARMÁCIA Zé', city: 'São Paulo' })
    const r = validateRows(sheet(['', 'farmacia ze', 'SAO PAULO', '', ''], ['', 'Nova', 'X', '', ''], ['', 'Nova', 'X', '', '']), MAP, 'COMPETITOR', [c])
    expect(r.map((x) => x.actions[0])).toEqual(['skip', 'create', 'skip'])
    expect(buildImport(r, (x) => x.actions[0], false)).toMatchObject({ created: 1, skipped: 2 })
  })
  it('atualização preserva coordenadas e campos vazios salvo autorização', () => {
    const cur = make({ name: 'A', brand: 'B', latitude: -23, longitude: -46, locationSource: 'MANUAL' })
    const data = { ...EMPTY_DATA, name: 'N', latitude: -22, longitude: -47, locationSource: 'COORDINATES' as const }
    expect(mergeRecord(cur, data, false)).toMatchObject({ name: 'N', brand: 'B', latitude: -23, locationSource: 'MANUAL' })
    expect(mergeRecord(cur, data, true)).toMatchObject({ latitude: -22, locationSource: 'COORDINATES' })
  })
})

describe('filtros', () => {
  it('combina pesquisa, município e bandeira', () => {
    const items = [make({ name: 'Drogaria Ação', city: 'Santos', state: 'SP', brand: 'X' }), make({ name: 'Outra', externalCode: 'Z-9', city: 'Santos', state: 'RJ' })]
    expect(applyFilters(items, { ...EMPTY_FILTERS, query: 'acao' })).toHaveLength(1)
    expect(applyFilters(items, { ...EMPTY_FILTERS, query: 'z-9' })).toHaveLength(1)
    expect(applyFilters(items, { ...EMPTY_FILTERS, query: '???' })).toHaveLength(0)
    expect(applyFilters(items, { ...EMPTY_FILTERS, city: 'santos|sp', brand: 'x' })).toHaveLength(1)
  })
})

describe('backup', () => {
  const wrap = (establishments: unknown[]) => JSON.stringify({ app: 'GeoPharma', version: 1, generatedAt: '2026-01-01', establishments })
  it('rejeita arquivos inválidos', () => {
    for (const t of ['{', '{}', wrap([{}]), wrap([make({ name: 'A' }), make({ name: 'B' })])]) expect(() => parseBackup(t)).toThrow()
  })
  it('ida e volta preserva o registro', () => {
    const e = make({ name: 'A', latitude: -23, longitude: -46, locationSource: 'MANUAL' })
    expect(parseBackup(wrap([e])).establishments).toEqual([e])
  })
  it('mesclagem mantém o mais recente e aponta conflito de código', () => {
    const cur = [make({ id: 'a', type: 'OWN', externalCode: '1', updatedAt: '2026-05-01T00:00:00Z' })]
    const plan = planMerge(cur, [make({ id: 'a' }), make({ id: 'b', type: 'OWN', externalCode: '1' }), make({ id: 'c' })])
    expect([plan.kept, plan.conflicts.length, plan.added.length]).toEqual([1, 1, 1])
  })
})

it('geocodificação envia somente o endereço', () => {
  const q = buildQuery(make({ name: 'SEGREDO', brand: 'SEGREDO', externalCode: 'SEGREDO', notes: 'SEGREDO', street: 'Rua A', number: '1', city: 'Santos', state: 'SP' }))
  expect(q).toEqual({ street: '1 Rua A', city: 'Santos', state: 'SP', country: 'Brasil' })
})

describe('bricks', () => {
  const bricks = parseBricks(JSON.parse(bricksFile))
  it('arquivo publicado tem os 14 bricks selecionados', () => {
    const selected = JSON.parse(selectionFile).codigos
    expect(bricks.map((b) => b.code)).toEqual(selected)
  })
  it.each([
    ['Paranavaí', -23.08, -52.4604, '1871'],
    ['Tapejara', -23.7337, -52.8713, '1865'],
    ['Cerro Azul, Maringá', -23.4345, -51.9349, '1855'],
    ['São Paulo (fora)', -23.55, -46.63, null],
  ])('%s', (_, lat, lng, code) => expect(findBrick(bricks, lat, lng)?.code ?? null).toBe(code))
  it('ponto do rótulo fica dentro do próprio brick', () => {
    for (const b of bricks) expect(findBrick([b], b.labelPoint[1], b.labelPoint[0])?.code).toBe(b.code)
  })
  it('filtro por brick e "fora dos bricks"; sem coordenadas não entra', () => {
    const items = [
      make({ id: 'a', name: 'A', latitude: -23.08, longitude: -52.4604 }),
      make({ id: 'b', name: 'B', latitude: -23.55, longitude: -46.63 }),
      make({ id: 'c', name: 'C' }),
    ]
    const brickOf = (e: Establishment) => (e.latitude === null ? null : findBrick(bricks, e.latitude, e.longitude!))
    expect(applyFilters(items, { ...EMPTY_FILTERS, brick: '1871' }, brickOf).map((e) => e.id)).toEqual(['a'])
    expect(applyFilters(items, { ...EMPTY_FILTERS, brick: 'fora' }, brickOf).map((e) => e.id)).toEqual(['b'])
    expect(applyFilters(items, EMPTY_FILTERS, brickOf)).toHaveLength(3)
  })
})
