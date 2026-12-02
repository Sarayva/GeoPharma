import * as XLSX from 'xlsx'
import { describe, expect, it } from 'vitest'
import { EMPTY_DATA } from '../src/constants/establishment'
import { detectHeader, suggestMapping } from '../src/services/excel/columnMapping'
import { openWorkbook, sheetToMatrix } from '../src/services/excel/parseWorkbook'
import { applySheetNote, buildImport, mergeRecord, validateRows } from '../src/services/excel/validateImport'
import { parseBackup, planMerge } from '../src/services/export/backup'
import { buildQuery } from '../src/services/geocoding/geocoder'
import { findBrick, parseBricks } from '../src/services/bricks/bricks'
import bricksFile from '../public/data/bricks_fsp.geojson?raw'
import selectionFile from '../scripts/bricks-selecionados.json?raw'
import type { Establishment } from '../src/types/establishment'
import { checkCoordinates } from '../src/utils/coordinates'
import { canonicalCity, cleanText, formatCnpj, normalizeCode, normalizeData, normalizeZip, parseCoordinate } from '../src/services/validation/normalize'
import { isValidCnpj, pendenciesOf, recordIssues } from '../src/services/validation/rules'
import { applyFilters, EMPTY_FILTERS } from '../src/utils/filters'
import { backupStatus } from '../src/services/storage/settings'
import { migrateV3 } from '../src/services/storage/migrations'
import { DEFAULT_ANALYSIS } from '../src/constants/analysis'
import { analyzeAll, analyzeStore, classify, type StoreAnalysis } from '../src/services/analysis/competition'
import { destination, distanceMeters } from '../src/services/analysis/distance'

const make = (p: Partial<Establishment>): Establishment => ({
  ...EMPTY_DATA, id: 'x', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', ...p, active: p.active ?? true,
})
const sheet = (...rows: string[][]) => rows.map((cells, i) => ({ rowNumber: i + 2, cells }))
const MAP = { externalCode: 0, name: 1, city: 2, latitude: 3, longitude: 4 }

describe('coordenadas digitadas (formato)', () => {
  it.each([
    ['-23.55', '-51.9', 'ok'], ['-23,55', '-51,9', 'ok'], ['', '', 'empty'], ['-23.5', '', 'invalid'],
    ['0', '0', 'invalid'], ['abc', '1', 'invalid'],
  ])('%s / %s => %s', (a, b, kind) => expect(checkCoordinates(a, b).kind).toBe(kind))
})

describe('regras de validação', () => {
  const codes = (e: Partial<Establishment>) => recordIssues(normalizeData(make({ name: 'X', ...e }))).map((i) => i.code)
  const IN_PR = { latitude: -23.42, longitude: -51.93, locationSource: 'COORDINATES' as const }

  it('CNPJ válido e com dígito inválido', () => {
    expect(isValidCnpj(normalizeCode('00.477.061/0013-88'))).toBe(true)
    expect(codes({ externalCode: '00.477.061/0013-88' })).not.toContain('CNPJ_INVALID')
    expect(codes({ externalCode: '79.430.681/0248-11' })).toContain('CNPJ_INVALID')
    expect(codes({ externalCode: '' })).toContain('CNPJ_MISSING')
  })
  it('CNPJ guarda só dígitos e recupera zeros perdidos pelo Excel', () => {
    expect(normalizeCode('00.477.061/0013-88')).toBe('00477061001388')
    expect(normalizeCode('0.477.061/0049-99')).toBe('00477061004999')
    expect(isValidCnpj(normalizeCode('00477061/0029-45'))).toBe(true)
    expect(formatCnpj('00477061001388')).toBe('00.477.061/0013-88')
    expect(normalizeCode('LJ-12')).toBe('LJ-12')
  })
  it.each(['86990-00', '873010-000'])('CEP %s sem 8 dígitos', (zip) => {
    expect(codes({ zipCode: zip, city: 'Marialva' })).toContain('CEP_INVALID')
  })
  it('CEP fora da faixa da cidade; cidade fora da tabela não avisa', () => {
    expect(codes({ zipCode: '87050-671', city: 'Mandaguari' })).toContain('CEP_OUT_OF_RANGE')
    expect(codes({ zipCode: '86975-000', city: 'MANDAGUARI' })).not.toContain('CEP_OUT_OF_RANGE')
    expect(codes({ zipCode: '95012-080', city: 'Porto Rico' })).toContain('CEP_OUT_OF_RANGE')
    expect(codes({ zipCode: '80010-000', city: 'Curitiba' })).not.toContain('CEP_OUT_OF_RANGE')
    expect(normalizeZip('87.050-671')).toBe('87050671')
  })
  it('número ausente e município ausente', () => {
    expect(codes({ number: '' })).toContain('NUMBER_MISSING')
    expect(codes({ number: 'Lt 51', city: 'Tapejara' })).not.toContain('NUMBER_MISSING')
  })
  it('sem coordenadas e fora do Paraná são bloqueantes', () => {
    expect(recordIssues(make({ name: 'X' })).find((i) => i.code === 'NO_COORDINATES')?.level).toBe('BLOCKING')
    const sp = recordIssues(make({ name: 'X', latitude: -23.55, longitude: -46.63 }))
    expect(sp.find((i) => i.code === 'OUTSIDE_AREA')).toMatchObject({ level: 'BLOCKING', message: 'Coordenada fora do Paraná' })
    expect(recordIssues(make({ name: 'X', latitude: -51.93, longitude: -23.42 }))[0].message).toBe('Latitude e longitude parecem invertidas')
    expect(codes(IN_PR)).not.toContain('NO_COORDINATES')
  })
  it('separador decimal perdido: -2345129546321420 -> -23.45129546321420, com aviso', () => {
    const p = parseCoordinate('-2345129546321420', 'lat')
    expect(p.corrected).toBe(true)
    expect(p.value).toBeCloseTo(-23.4512954632142, 12)
    expect(parseCoordinate('-5193456', 'lng')).toMatchObject({ value: -51.93456, corrected: true })
  })
  it('sinal positivo no PR: 23.41 -> -23.41, com aviso', () => {
    expect(parseCoordinate('23.41', 'lat')).toEqual({ value: -23.41, corrected: true })
    expect(parseCoordinate('-51,93', 'lng')).toEqual({ value: -51.93, corrected: false })
    expect(codes({ ...IN_PR, locationSource: 'AUTO_CORRECTED' })).toContain('COORDINATE_CORRECTED')
  })
  it('cidade com grafia oficial, comparada sem acento', () => {
    expect(canonicalCity('PARANAVAI')).toBe('Paranavaí')
    expect(canonicalCity('Marialva ')).toBe('Marialva')
    expect(canonicalCity('  paiçandu')).toBe('Paiçandu')
    expect(canonicalCity('SÃO PAULO')).toBe('São Paulo')
    expect(cleanText('  Av.   Brasil  ')).toBe('Av. Brasil')
  })
  it('coordenada idêntica com endereço diferente', () => {
    const a = make({ id: 'a', name: 'A', street: 'Av. Paraná', number: '863', ...IN_PR })
    const b = make({ id: 'b', name: 'B', street: 'Av. Distrito Federal', number: '1326', ...IN_PR })
    const c = make({ id: 'c', name: 'C', street: 'Avenida Paraná', number: '863', ...IN_PR })
    const p = pendenciesOf([a, b])
    expect(p.get('a')!.map((i) => i.message)).toContain('Coordenada idêntica a B – provável cópia')
    expect(pendenciesOf([a, c]).get('a')!.map((i) => i.code)).not.toContain('IDENTICAL_COORDINATE')
  })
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
  // Colunas: código, nome, cidade, lat, lng, logradouro, número, bandeira
  const COLS = { ...MAP, street: 5, number: 6, brand: 7 }
  const row = (code: string, name: string, lat = '-23.42', lng = '-51.93', street = 'Av. Brasil', num = '100', brand = 'Rede') =>
    [code, name, 'Maringá', lat, lng, street, num, brand]
  const VALID = '00.477.061/0013-88'
  const VALID2 = '00477061000144'

  it('nome ausente impede a importação; sem coordenadas importa com bloqueio', () => {
    const [a, b] = validateRows(sheet(['1', '', 'X', '', ''], ['2', 'B', '', '', '']), MAP, 'OWN', [])
    expect(a.actions).toEqual(['skip'])
    expect(a.issues[0]).toMatchObject({ level: 'ERROR', message: 'Nome ausente' })
    expect(b.actions[0]).toBe('create')
    expect(b.issues[0]).toMatchObject({ level: 'BLOCKING', message: 'Sem latitude/longitude' })
  })
  it('coordenada com separador perdido é corrigida e marcada para conferência', () => {
    const [r] = validateRows(sheet(row(VALID, 'A', '-2345129546321420', '-5193456')), COLS, 'COMPETITOR', [])
    expect(r.data).toMatchObject({ longitude: -51.93456, locationSource: 'AUTO_CORRECTED' })
    expect(r.issues.map((i) => i.message)).toContain('Coordenada corrigida automaticamente – conferir no mapa')
  })
  it('mesmo CNPJ: já cadastrado -> Atualizar; repetido na planilha -> Ignorar', () => {
    const own = make({ id: 'o', type: 'OWN', externalCode: '00477061001388', name: 'Velha' })
    const r = validateRows(sheet(row(VALID, 'N'), row('00477061001388', 'M', '-23.5', '-51.8', 'Rua X', '9')), COLS, 'OWN', [own])
    expect(r[0]).toMatchObject({ actions: ['update', 'skip'], match: { id: 'o' }, duplicate: 'strong' })
    expect(r[1]).toMatchObject({ actions: ['skip'], duplicate: 'strong' })
    // O cadastrado já será atualizado pela linha 2; a repetição só pode ser ignorada.
    expect(r[1].issues.map((i) => i.message)).toContain('Repetição da linha 2 (mesmo CNPJ)')
  })
  it('P1: reimportar com linha repetida não deixa nada em "Revisar"', () => {
    // Cenário da Nissei Av. Brasil 3746: a linha repetida foi ignorada na 1ª importação.
    const existing = make({ id: 'n', type: 'COMPETITOR', name: 'Nissei – Avenida Brasil, 3746', externalCode: '79430682008450', brand: 'Nissei', street: 'AVENIDA BRASIL', number: '3746', city: 'Maringá', latitude: -23.4207, longitude: -51.9376 })
    const r = validateRows(sheet(
      row('79.430.682/0084-50', 'Nissei – Avenida Brasil, 3746', '-23.4207', '-51.9376', 'AVENIDA BRASIL', '3746', 'Nissei'),
      row('', 'Nissei – Avenida Brasil, 3746 (2)', '-23.4208', '-51.9376', 'Av. Brasil', '3746', 'Nissei'),
    ), COLS, 'COMPETITOR', [existing])
    expect(r.map((x) => x.actions[0])).toEqual(['update', 'skip'])
    expect(r[1].issues.map((i) => i.message)).toContain('Repetição da linha 2 (mesmo endereço)')
    expect(r.some((x) => x.actions[0] === 'review')).toBe(false)
  })
  it('mesmo endereço ("Av." = "Avenida") é possível duplicidade em Revisar', () => {
    const r = validateRows(sheet(
      row('', 'Nissei Brasil', '-23.42', '-51.93', 'AVENIDA BRASIL', '3746', 'Nissei'),
      row('', 'Nissei Av Brasil', '-23.43', '-51.94', 'Av. Brasil', '3746', 'Nissei'),
    ), COLS, 'COMPETITOR', [])
    expect(r[1]).toMatchObject({ duplicate: 'possible', actions: ['review', 'create', 'skip'] })
    expect(r[1].issues.map((i) => i.message)).toContain('Possível duplicidade: Mesmo endereço de Nissei Brasil (linha 2)')
  })
  it('mesma bandeira a menos de 80 m é possível duplicidade; outra bandeira não', () => {
    const existing = make({ id: 'd', type: 'COMPETITOR', name: 'Droga Raia 1245', brand: 'Droga Raia', street: 'R. Getúlio Vargas', number: '1245', city: 'Paranavaí', latitude: -23.08022967, longitude: -52.46177557 })
    const r = validateRows(sheet(
      row('', 'Droga Raia 1201', '-23.08018817', '-52.46179428', 'R. Getúlio Vargas', '1201', 'Droga Raia'),
      row('', 'Outra', '-23.08018817', '-52.46179428', 'R. Getúlio Vargas', '1301', 'Nissei'),
    ), COLS, 'COMPETITOR', [existing])
    expect(r[0]).toMatchObject({ duplicate: 'possible', match: { id: 'd' }, actions: ['review', 'update', 'create', 'skip'] })
    expect(r[0].issues.some((i) => /Mesma bandeira a \d+ m de Droga Raia 1245 \(já cadastrado\)/.test(i.message))).toBe(true)
    expect(r[1].duplicate).toBe(null)
  })
  it('lojas próprias não são comparadas por proximidade', () => {
    const r = validateRows(sheet(row(VALID, 'A', '-23.42', '-51.93', 'Rua A', '1', ''), row(VALID2, 'B', '-23.42001', '-51.93001', 'Rua B', '2', '')), COLS, 'OWN', [])
    expect(r[1].duplicate).toBe(null)
  })
  it('reimportar concorrente sem CNPJ oferece Atualizar existente', () => {
    const existing = make({ id: 'e', type: 'COMPETITOR', name: 'Drogamais Carmen', street: 'AV. CARMEN MIRANDA', number: '1660', city: 'Maringá', brand: 'Drogamais', latitude: -23.46, longitude: -51.91 })
    const [r] = validateRows(sheet(row('', 'DROGAMAIS CARMEN', '-23.46', '-51.91', 'Avenida Carmen Miranda', '1660', 'Drogamais')), COLS, 'COMPETITOR', [existing])
    expect(r).toMatchObject({ duplicate: 'strong', actions: ['update', 'skip', 'create'], match: { id: 'e' } })
    expect(buildImport([r], (x) => x.actions[0], false)).toMatchObject({ created: 0, updated: 1 })
  })
  it('atualização preserva coordenadas e campos vazios salvo autorização', () => {
    const cur = make({ name: 'A', brand: 'B', latitude: -23, longitude: -51, locationSource: 'MANUAL' })
    const data = { ...EMPTY_DATA, name: 'N', latitude: -24, longitude: -52, locationSource: 'COORDINATES' as const }
    expect(mergeRecord(cur, data, false)).toMatchObject({ name: 'N', brand: 'B', latitude: -23, locationSource: 'MANUAL' })
    expect(mergeRecord(cur, data, true)).toMatchObject({ latitude: -24, locationSource: 'COORDINATES' })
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
      make({ id: 'b', name: 'B', latitude: -25.43, longitude: -49.27 }), // Curitiba: no PR, fora dos bricks
      make({ id: 'c', name: 'C' }),
    ]
    const brickOf = (e: Establishment) => (e.latitude === null ? null : findBrick(bricks, e.latitude, e.longitude!))
    expect(applyFilters(items, { ...EMPTY_FILTERS, brick: '1871' }, { brickOf }).map((e) => e.id)).toEqual(['a'])
    expect(applyFilters(items, { ...EMPTY_FILTERS, brick: 'fora' }, { brickOf }).map((e) => e.id)).toEqual(['b'])
    expect(applyFilters(items, EMPTY_FILTERS, { brickOf })).toHaveLength(3)
  })
})

describe('proteção dos dados (P2)', () => {
  const now = Date.parse('2026-12-10T12:00:00Z')
  it('alerta: nunca houve backup, alterações depois dele, ou mais de 7 dias', () => {
    expect(backupStatus(null, null, false, now).alert).toBe(null)
    expect(backupStatus(null, '2026-12-09T00:00:00Z', true, now).alert).toBe('Nenhum backup gerado ainda.')
    expect(backupStatus('2026-12-09T00:00:00Z', '2026-12-09T10:00:00Z', true, now).alert).toBe('Há alterações depois do último backup.')
    expect(backupStatus('2026-12-01T00:00:00Z', '2026-11-30T00:00:00Z', true, now).alert).toBe('O último backup tem mais de 7 dias.')
    expect(backupStatus('2026-12-09T10:00:00Z', '2026-12-09T09:00:00Z', true, now).alert).toBe(null)
  })
})

describe('inativação (P4)', () => {
  it('migração v3 deixa todos ativos e não mexe em quem já tem o campo', () => {
    const old = { ...make({ name: 'A' }) } as Partial<Establishment>
    delete old.active
    migrateV3(old as Establishment)
    expect(old.active).toBe(true)
    const off = make({ name: 'B', active: false })
    migrateV3(off)
    expect(off.active).toBe(false)
  })
  it('filtro Situação: padrão Ativos; Inativos; Todos', () => {
    const items = [make({ id: 'a', name: 'A' }), make({ id: 'b', name: 'B', active: false })]
    expect(applyFilters(items, EMPTY_FILTERS).map((e) => e.id)).toEqual(['a'])
    expect(applyFilters(items, { ...EMPTY_FILTERS, status: 'inactive' }).map((e) => e.id)).toEqual(['b'])
    expect(applyFilters(items, { ...EMPTY_FILTERS, status: '' })).toHaveLength(2)
  })
  it('importação não reativa e avisa quando corresponde a um inativo', () => {
    const off = make({ id: 'o', type: 'COMPETITOR', name: 'Fechada', externalCode: '00477061001388', active: false })
    const [r] = validateRows(sheet(['00.477.061/0013-88', 'Fechada', 'Maringá', '-23.42', '-51.93']), MAP, 'COMPETITOR', [off])
    expect(r.issues.map((i) => i.code)).toContain('INACTIVE_MATCH')
    expect(buildImport([r], () => 'update', false).records[0].active).toBe(false)
  })
  it('backup antigo, sem o campo, restaura como ativo', () => {
    const e = { ...make({ name: 'A' }) } as Partial<Establishment>
    delete e.active
    const text = JSON.stringify({ app: 'GeoPharma', version: 1, generatedAt: '2026-01-01', establishments: [e] })
    expect(parseBackup(text).establishments[0].active).toBe(true)
  })
})

describe('posição conferida (P5)', () => {
  const base = { name: 'X', externalCode: '00477061001388', zipCode: '87010000', city: 'Maringá', number: '1', latitude: -23.42, longitude: -51.93 }
  it('coordenada corrigida avisa até ser conferida', () => {
    const codes = (p: Partial<Establishment>) => recordIssues(make({ ...base, ...p })).map((i) => i.code)
    expect(codes({ locationSource: 'AUTO_CORRECTED', locationConfirmedAt: null })).toContain('COORDINATE_CORRECTED')
    expect(codes({ locationSource: 'AUTO_CORRECTED', locationConfirmedAt: '2026-12-02T10:00:00Z' })).not.toContain('COORDINATE_CORRECTED')
  })
  it('importação que troca a coordenada desfaz a conferência', () => {
    const cur = make({ ...base, locationSource: 'MANUAL', locationConfirmedAt: '2026-12-01T00:00:00Z' })
    const data = { ...EMPTY_DATA, name: 'X', latitude: -24, longitude: -52, locationSource: 'COORDINATES' as const }
    expect(mergeRecord(cur, data, false).locationConfirmedAt).toBe('2026-12-01T00:00:00Z')
    expect(mergeRecord(cur, data, true).locationConfirmedAt).toBe(null)
  })
  it('backup preserva a data de conferência', () => {
    const e = make({ ...base, locationSource: 'MANUAL', locationConfirmedAt: '2026-12-01T00:00:00.000Z' })
    const text = JSON.stringify({ app: 'GeoPharma', version: 1, generatedAt: '2026-12-02', establishments: [e] })
    expect(parseBackup(text).establishments[0].locationConfirmedAt).toBe('2026-12-01T00:00:00.000Z')
  })
})

describe('pendências da planilha (P6)', () => {
  const COLS = { ...MAP, notes: 5, sheetNotes: 6 }
  const NOTE = 'CNPJ ausente | Coordenada corrigida automaticamente (separador decimal/sinal perdido) – conferir no mapa'
  it('PENDENCIAS é reconhecida e associada às observações', () => {
    expect(suggestMapping(['NOME', 'OBSERVACOES', 'PENDENCIAS'])).toMatchObject({ name: 0, notes: 1, sheetNotes: 2 })
  })
  it('acrescenta com prefixo, marca coordenada corrigida e não repete ao reimportar', () => {
    const date = new Date(2026, 11, 2)
    const created = applySheetNote({ ...EMPTY_DATA, name: 'A', notes: 'obs antiga', latitude: -23.4, longitude: -51.9, locationSource: 'COORDINATES' }, NOTE, date)
    expect(created.notes).toBe(`obs antiga\n[Importação 02/12/2026] ${NOTE}`)
    expect(created.locationSource).toBe('AUTO_CORRECTED')
    const again = applySheetNote(created, NOTE, new Date(2026, 11, 9))
    expect(again.notes).toBe(created.notes)
  })
  it('posição já conferida não volta para a fila', () => {
    const ok = applySheetNote({ ...EMPTY_DATA, name: 'A', latitude: -23.4, longitude: -51.9, locationSource: 'MANUAL', locationConfirmedAt: '2026-12-01T00:00:00Z' }, NOTE)
    expect(ok.locationSource).toBe('MANUAL')
  })
  it('na atualização, observações existentes são mantidas', () => {
    const cur = make({ id: 'c', type: 'COMPETITOR', name: 'Drogamais X', externalCode: '', street: 'Rua A', number: '1', city: 'Maringá', notes: 'visitada em 2025', latitude: -23.42, longitude: -51.93 })
    const rows = sheet(['', 'Drogamais X', 'Maringá', '-23.42', '-51.93', '', NOTE].map(String))
    const [r] = validateRows(rows.map((x) => ({ ...x, cells: [...x.cells.slice(0, 5), '', NOTE, 'Rua A', '1'] })), { ...COLS, street: 7, number: 8 }, 'COMPETITOR', [cur])
    expect(r.actions[0]).toBe('update')
    const [saved] = buildImport([r], () => 'update', false).records
    expect(saved.notes.startsWith('visitada em 2025\n[Importação ')).toBe(true)
    expect(saved.locationSource).toBe('AUTO_CORRECTED')
    expect(r.issues.map((i) => i.code)).toContain('COORDINATE_CORRECTED')
  })
})

describe('análise de concorrência', () => {
  const cfg = DEFAULT_ANALYSIS
  const own = (id: string, lat: number, lng: number, p: Partial<Establishment> = {}) => make({ id, type: 'OWN', name: id, latitude: lat, longitude: lng, locationSource: 'COORDINATES', ...p })
  const comp = (id: string, lat: number, lng: number, p: Partial<Establishment> = {}) => make({ id, type: 'COMPETITOR', name: id, brand: 'Rede', latitude: lat, longitude: lng, locationSource: 'COORDINATES', ...p })
  // Ponto a uma distância exata (em metros) ao norte de uma origem.
  const north = (o: { latitude: number; longitude: number }, m: number) => destination(o, m, 0)
  const O = { latitude: -23.42, longitude: -51.93 }

  it('distanceMeters com valores conhecidos (1%)', () => {
    // Praça da Sé (SP) -> Praça Tiradentes (Curitiba): ~339 km
    const d = distanceMeters({ latitude: -23.5505, longitude: -46.6333 }, { latitude: -25.4284, longitude: -49.2733 })
    expect(Math.abs(d - 339_000) / 339_000).toBeLessThan(0.01)
    // 1 grau de latitude ~ 111,2 km
    expect(Math.abs(distanceMeters({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 }) - 111_195) / 111_195).toBeLessThan(0.01)
    expect(distanceMeters(O, O)).toBe(0)
  })
  it('contagens nos raios, inclusive no limite exato de 300 m', () => {
    const at = (m: number, id: string) => comp(id, north(O, m).latitude, north(O, m).longitude)
    const r = analyzeStore(own('L', O.latitude, O.longitude), [at(100, 'a'), at(300, 'b'), at(300.5, 'c'), at(500, 'd'), at(999, 'e'), at(1001, 'f')], [], cfg)!
    expect(r.counts).toEqual([2, 4, 5])
    expect(r.nearby.map((n) => n.establishment.id)).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(r.nearby.map((n) => n.ring)).toEqual([1, 1, 2, 2, 3])
    expect(r.score).toBe(3 * 2 + 2 * 2 + 1)
    expect(r.nearestCompetitor!.establishment.id).toBe('a')
    expect(r.byBrand.Rede).toEqual([2, 4, 5])
  })
  it('loja própria mais próxima', () => {
    const p = north(O, 800)
    const r = analyzeStore(own('L', O.latitude, O.longitude), [], [own('L', O.latitude, O.longitude), own('M', p.latitude, p.longitude)], cfg)!
    expect(r.nearestOwn!.establishment.id).toBe('M')
    expect(r.nearestOwn!.meters).toBeCloseTo(800, 0)
  })
  it('inativos e registros sem coordenada são ignorados', () => {
    const near = north(O, 50)
    const items = [
      own('L', O.latitude, O.longitude),
      own('Inativa', O.latitude, O.longitude, { active: false }),
      comp('ok', near.latitude, near.longitude),
      comp('off', near.latitude, near.longitude, { active: false }),
      comp('semcoord', 0, 0, { latitude: null, longitude: null }),
    ]
    const res = analyzeAll(items, cfg)
    expect(res.map((r) => r.store.id)).toEqual(['L'])
    expect(res[0].counts).toEqual([1, 1, 1])
  })
  it('filtro por bandeira recalcula as contagens', () => {
    const a = north(O, 100)
    const items = [own('L', O.latitude, O.longitude), comp('n', a.latitude, a.longitude, { brand: 'Nissei' }), comp('r', a.latitude, a.longitude, { brand: 'Droga Raia' })]
    expect(analyzeAll(items, cfg)[0].counts[0]).toBe(2)
    expect(analyzeAll(items, cfg, { brand: 'NISSEI' })[0].counts[0]).toBe(1)
  })
  const scored = (scores: number[]) => scores.map((score, i) => ({ store: make({ id: String(i) }), score, counts: [0, 0, 0], nearby: [], byBrand: {}, nearestCompetitor: null, nearestOwn: null, pressure: null, imprecise: [] }) as StoreAnalysis)
  it('tercis, com empates na mesma classe e 0 sempre Baixa', () => {
    const p = classify(scored([0, 1, 2, 3, 4, 5, 6, 7, 8]), cfg).map((r) => r.pressure)
    expect(p).toEqual(['LOW', 'LOW', 'LOW', 'MEDIUM', 'MEDIUM', 'MEDIUM', 'HIGH', 'HIGH', 'HIGH'])
    const ties = classify(scored([2, 2, 2, 2, 5, 9]), cfg).map((r) => r.pressure)
    expect(ties.slice(0, 4).every((x) => x === ties[0])).toBe(true)
    expect(classify(scored([4, 4, 4]), cfg).map((r) => r.pressure)).toEqual(['MEDIUM', 'MEDIUM', 'MEDIUM'])
  })
  it('menos de 3 lojas usa os limites fixos', () => {
    expect(classify(scored([25, 9]), cfg).map((r) => r.pressure)).toEqual(['HIGH', 'MEDIUM'])
    expect(classify(scored([0]), cfg)[0].pressure).toBe('LOW')
  })
  it('distâncias imprecisas: coordenada corrigida, geocodificada ou idêntica', () => {
    const a = north(O, 100)
    const base = [own('L', O.latitude, O.longitude)]
    expect(analyzeAll([...base, comp('c', a.latitude, a.longitude)], cfg)[0].imprecise).toEqual([])
    expect(analyzeAll([...base, comp('c', a.latitude, a.longitude, { locationSource: 'AUTO_CORRECTED' })], cfg)[0].imprecise.length).toBe(1)
    expect(analyzeAll([...base, comp('c', a.latitude, a.longitude, { locationSource: 'AUTO_CORRECTED', locationConfirmedAt: '2026-12-02T00:00:00Z' })], cfg)[0].imprecise).toEqual([])
    const twins = [comp('x', a.latitude, a.longitude, { street: 'Rua A', number: '1' }), comp('y', a.latitude, a.longitude, { street: 'Rua B', number: '2' })]
    expect(analyzeAll([...base, ...twins], cfg)[0].imprecise).toEqual(['concorrente: coordenada idêntica a outro registro'])
  })
})
