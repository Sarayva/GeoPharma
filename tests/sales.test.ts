import { describe, expect, it } from 'vitest'
import { EMPTY_DATA } from '../src/constants/establishment'
import { buildImport, validateRows } from '../src/services/excel/validateImport'
import { parseBackup, planSalesMerge } from '../src/services/export/backup'
import { recordsOfImport } from '../src/services/storage/imports'
import { buildView, monthlySeries, summarize } from '../src/services/sales/aggregate'
import { matchBranches, nameSimilarity } from '../src/services/sales/matching'
import { branchCode, parseAmount, parseMonth, parseSales } from '../src/services/sales/parseSales'
import { comparisonRange, describeRange, resolvePeriod } from '../src/services/sales/periods'
import type { Establishment } from '../src/types/establishment'
import { IGNORE_BRANCH, type SalesRecord } from '../src/types/sales'

const sheet = (...rows: string[][]) => rows.map((cells, i) => ({ rowNumber: i + 1, cells }))
const HEADER = ['Filial', 'Nome Filial', 'Mês/Ano', 'Mês', 'Ano', 'Venda Líquida', 'Qtde Clientes', 'Margem Bruta R$', 'Margem Bruta %', 'Ticket Médio']
const store = (id: string, name: string, externalCode = ''): Establishment => ({
  ...EMPTY_DATA, type: 'OWN', id, name, externalCode, active: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
})
const rec = (branch: string, month: string, revenue: number, customers = 100, margin = revenue * 0.4): SalesRecord => ({
  branch, branchName: `${branch.padStart(3, '0')} - LOJA ${branch}`, month, revenue, customers, margin, importedAt: '2026-12-02T00:00:00Z',
})
const all = () => true

describe('leitura da planilha de vendas', () => {
  it.each([
    ['R$ 4.578,56', 4578.56], ['10,44%', 10.44], ['73544.1400000002', 73544.1400000002], ['1.919', 1919], ['737', 737], ['', null], ['abc', null],
  ])('valor %s -> %s', (text, n) => expect(parseAmount(text)).toBe(n))

  it.each([
    ['Dez/2026', '2026-12'], ['Março/2025', '2025-03'], ['marco 2025', '2025-03'], ['12/2026', '2026-12'], ['01/07/2026', '2026-07'],
    ['2026-07', '2026-07'], ['46204', '2026-07'], ['Dezembro', null], ['13/2026', null],
  ])('mês %s -> %s', (text, m) => expect(parseMonth(text)).toBe(m))

  it('código da filial sem zeros à esquerda', () => {
    expect(branchCode('006')).toBe('6')
    expect(branchCode('1001')).toBe('1001')
    expect(branchCode('Total')).toBe('')
  })

  it('lê a exportação, ignora o Total e aponta linha repetida ou inválida', () => {
    const parsed = parseSales(sheet(
      HEADER,
      ['6', '006 - 24HORAS', 'Jul/2026', 'Julho', '2026', '1830589.9', '19250', '610573.03', '0.33', '95.09'],
      ['6', '006 - 24HORAS', 'Jul/2026', 'Julho', '2026', '1', '1', '1', '0', '0'],
      ['12', '012 - FARROUPILHA', 'xx', '', '', '10', '1', '1', '0', '0'],
      ['3', '003 - BORBA GATO', 'Jul/2026', 'Julho', '2026', '', '1', '1', '0', '0'],
      ['Total', '', '', '', '', '1830590.9', '19251', '610574.03', '0.33', '95'],
    ))
    expect(parsed.records).toEqual([{ branch: '6', branchName: '006 - 24HORAS', month: '2026-07', revenue: 1830589.9, customers: 19250, margin: 610573.03 }])
    expect(parsed.issues.map((i) => i.rowNumber)).toEqual([3, 4, 5])
    expect(parsed.ignored).toBe(1)
  })

  it('usa Mês e Ano quando não há Mês/Ano', () => {
    const parsed = parseSales(sheet(
      ['Filial', 'Mês', 'Ano', 'Venda Líquida', 'Qtde Clientes', 'Margem Bruta R$'],
      ['3', 'Fevereiro', '2025', '10', '2', '4'],
      ['3', '3', '2025', '10', '2', '4'],
    ))
    expect(parsed.records.map((r) => r.month)).toEqual(['2025-02', '2025-03'])
  })

  it('"Margem Bruta %" não serve como margem em R$; colunas que faltam são listadas', () => {
    expect(() => parseSales(sheet(['Filial', 'Mês/Ano', 'Venda Líquida', 'Qtde Clientes', 'Margem Bruta %'], ['1', 'Jan/2026', '1', '1', '0.3'])))
      .toThrow(/Margem Bruta R\$/)
    expect(() => parseSales(sheet(['Nome', 'Endereço'], ['a', 'b']))).toThrow(/Filial/)
  })
})

describe('períodos', () => {
  const last = '2026-11'
  it('acumulado, ano cortado no último mês fechado, trimestre, mês e personalizado', () => {
    expect(resolvePeriod({ kind: 'ytd' }, last)).toEqual({ from: '2026-01', to: '2026-11', truncated: false })
    expect(resolvePeriod({ kind: 'year', year: 2026 }, last)).toEqual({ from: '2026-01', to: '2026-11', truncated: true })
    expect(resolvePeriod({ kind: 'year', year: 2025 }, last)).toEqual({ from: '2025-01', to: '2025-12', truncated: false })
    expect(resolvePeriod({ kind: 'quarter', year: 2026, quarter: 4 }, last)).toEqual({ from: '2026-10', to: '2026-11', truncated: true })
    expect(resolvePeriod({ kind: 'month', month: '2026-03' }, last)).toEqual({ from: '2026-03', to: '2026-03', truncated: false })
    expect(resolvePeriod({ kind: 'custom', from: '2026-05', to: '2025-10' }, last)).toEqual({ from: '2025-10', to: '2026-05', truncated: false })
    expect(resolvePeriod({ kind: 'year', year: 2027 }, last)).toBeNull()
  })

  it('comparação: mesmo período do ano anterior e período imediatamente anterior', () => {
    const q3 = { from: '2026-07', to: '2026-09' }
    expect(comparisonRange(q3, 'yoy')).toEqual({ from: '2025-07', to: '2025-09' })
    expect(comparisonRange(q3, 'prev')).toEqual({ from: '2026-04', to: '2026-06' })
    expect(comparisonRange({ from: '2026-01', to: '2026-01' }, 'prev')).toEqual({ from: '2025-12', to: '2025-12' })
    expect(comparisonRange(q3, 'none')).toBeNull()
  })

  it('nomes dos períodos', () => {
    expect(describeRange({ from: '2025-01', to: '2025-12' })).toBe('2025')
    expect(describeRange({ from: '2026-07', to: '2026-09' })).toBe('3º tri/2026')
    expect(describeRange({ from: '2026-01', to: '2026-11' })).toBe('Jan–Nov/2026')
    expect(describeRange({ from: '2026-07', to: '2026-07' })).toBe('Jul/2026')
    expect(describeRange({ from: '2025-10', to: '2026-03' })).toBe('Out/2025 a Mar/2026')
  })
})

describe('comparação de vendas', () => {
  const records = [
    rec('1', '2025-01', 100), rec('1', '2025-02', 100), rec('1', '2026-01', 120), rec('1', '2026-02', 130),
    rec('2', '2026-01', 50), rec('2', '2026-02', 50), // loja nova
    rec('3', '2025-01', 80), rec('3', '2025-02', 80), // sem venda em 2026
    rec('4', '2025-01', 40), rec('4', '2025-02', 40), rec('4', '2026-01', 60), // falta fevereiro
    rec('9', '2026-03', 999), // mês em aberto: fora
  ]
  const view = buildView(records, { spec: { kind: 'ytd' }, compare: 'yoy' }, '2026-02', all)!

  it('situação de cada filial e totais com margem e ticket recalculados', () => {
    expect(Object.fromEntries(view.rows.map((r) => [r.branch, r.status]))).toEqual({ 1: 'ok', 2: 'new', 3: 'closed', 4: 'partial' })
    const s = summarize(view.rows, true)
    expect(s.current.revenue).toBe(120 + 130 + 50 + 50 + 60)
    expect(s.previous!.revenue).toBe(200 + 160 + 80)
    expect(s.sameStore).toEqual({ current: expect.objectContaining({ revenue: 250 }), previous: expect.objectContaining({ revenue: 200 }), count: 1 })
  })

  it('sem dados no período de comparação, a comparação some (e é avisada)', () => {
    const v = buildView(records, { spec: { kind: 'year', year: 2025 }, compare: 'yoy' }, '2026-02', all)!
    expect(v.previous).toBeNull()
    expect(v.requested).toEqual({ from: '2024-01', to: '2024-12' })
    expect(v.rows.every((r) => r.status !== 'new')).toBe(true)
  })

  it('filial ignorada fica fora; série mensal alinhada com o mês do ano anterior', () => {
    const v = buildView(records, { spec: { kind: 'ytd' }, compare: 'yoy' }, '2026-02', (b) => b !== '2')!
    expect(v.byBranch.has('2')).toBe(false)
    expect(monthlySeries(records, v, (b) => b !== '2')).toEqual([
      { month: '2026-01', revenue: 180, previousMonth: '2025-01', previousRevenue: 220 },
      { month: '2026-02', revenue: 130, previousMonth: '2025-02', previousRevenue: 220 },
    ])
  })
})

describe('ligação filial × loja', () => {
  const stores = [
    store('a', 'Borba Gato'), store('b', 'Texeira Mendes'), store('c', 'Paiçandu'), store('d', 'Paiçandu Canção'),
    store('e', 'Sarandi Drive'), store('f', 'Sarandi UPA'), store('g', 'Marangoni'), store('h', 'Gastão'),
    store('i', 'São Paulo'), store('j', 'Marialva Hamada'), store('k', 'Cerro Azul', '2'), store('l', '24 Horas'),
  ]
  const branches = [
    ['3', '003 - BORBA GATO'], ['10', '010 - TEIXEIRA MENDES'], ['16', '016 - PAIÇANDU 1'], ['17', '017 - PAIÇANDU 2 CANCAO'],
    ['20', '020 - SARANDI 3 DRIVE'], ['21', '021 - SARANDI 4 UPA'], ['22', '022 - SARANDI 5 MARANGONI'], ['30', '030 - GASTAO VIDIGAL'],
    ['60', '060 - AV SAO PAULO'], ['31', '031 - MARIALVA 2 HAMADA'], ['2', '002 - QUALQUER NOME'], ['6', '006 - 24HORAS'], ['1001', '1001 - DEPOSITO NOVO'], ['50', '050 - SOMACO'],
  ].map(([branch, name]) => ({ branch, name }))

  it('liga pelo código, pelo nome e por nome parecido; depósito fica fora; sem par fica pendente', () => {
    const m = matchBranches(branches, stores, {})
    const got = Object.fromEntries([...m.values()].map((x) => [x.branch, `${x.storeId ?? '-'}:${x.source}`]))
    expect(got).toEqual({
      3: 'a:name', 10: 'b:similar', 16: 'c:similar', 17: 'd:similar', 20: 'e:similar', 21: 'f:similar', 22: 'g:similar',
      30: 'h:similar', 60: 'i:similar', 31: 'j:similar', 2: 'k:code', 6: 'l:name', 1001: '-:auto-ignored', 50: '-:none',
    })
    expect(m.get('1001')!.ignored).toBe(true)
  })

  it('decisão manual prevalece, inclusive "não é loja"', () => {
    const m = matchBranches(branches, stores, { 50: 'h', 3: IGNORE_BRANCH })
    expect(m.get('50')).toMatchObject({ storeId: 'h', source: 'manual' })
    expect(m.get('3')).toMatchObject({ storeId: null, ignored: true, source: 'manual' })
    // A loja escolhida manualmente não é usada de novo pela ligação automática.
    expect(m.get('30')!.storeId).toBeNull()
  })

  it('semelhança de nomes', () => {
    expect(nameSimilarity('016 - PAIÇANDU 1', 'Paiçandu')).toBe(1)
    expect(nameSimilarity('017 - PAIÇANDU 2 CANCAO', 'Paiçandu')).toBe(0.5)
    expect(nameSimilarity('050 - SOMACO', 'Borba Gato')).toBe(0)
  })
})

describe('backup com vendas', () => {
  const base = { app: 'GeoPharma', version: 1, generatedAt: '2026-12-02T00:00:00Z', establishments: [], imports: [] }
  it('backup antigo não traz vendas; backup novo valida as linhas', () => {
    expect(parseBackup(JSON.stringify(base)).sales).toBeUndefined()
    const b = parseBackup(JSON.stringify({ ...base, sales: [rec('1', '2026-01', 10)], salesLinks: { 1: 'a', 2: 5 } }))
    expect(b.sales).toHaveLength(1)
    expect(b.salesLinks).toEqual({ 1: 'a' })
    expect(() => parseBackup(JSON.stringify({ ...base, sales: [{ branch: '1' }] }))).toThrow(/vendas/)
  })
  it('mesclagem grava só o que falta ou é mais recente', () => {
    const old = { ...rec('1', '2026-01', 10), importedAt: '2026-01-01T00:00:00Z' }
    const newer = { ...rec('1', '2026-01', 20), importedAt: '2026-02-01T00:00:00Z' }
    expect(planSalesMerge([old], [newer, rec('2', '2026-01', 5)])).toHaveLength(2)
    expect(planSalesMerge([newer], [old])).toHaveLength(0)
  })
})

describe('correção de importações', () => {
  const meta = { id: 'imp1', fileName: 'CONCORRENTES.xlsx', sheetName: 'A', type: 'OWN' as const, importedAt: '2026-12-02T16:06:00.500Z', created: 2, updated: 0, skipped: 0 }
  const at = (id: string, createdAt: string, extra: Partial<Establishment> = {}) => ({ ...store(id, id), createdAt, updatedAt: createdAt, ...extra })

  it('encontra os registros pela importação ou, nas antigas, pelo horário e tipo', () => {
    const all = [
      at('a', '2026-12-02T16:06:00.100Z'), at('b', '2026-12-02T16:06:00.400Z'),
      at('c', '2026-12-02T15:56:00.000Z'), // importação anterior
      at('d', '2026-12-02T16:06:00.300Z', { type: 'COMPETITOR' }), // outro tipo
      at('e', '2026-12-02T16:06:00.200Z', { importId: 'outra' }),
    ]
    expect(recordsOfImport(meta, all).map((e) => e.id)).toEqual(['a', 'b'])
    expect(recordsOfImport(meta, [...all, at('f', '2020-01-01T00:00:00Z', { importId: 'imp1' })]).map((e) => e.id)).toEqual(['f'])
    expect(recordsOfImport({ ...meta, type: 'SALES' }, all)).toEqual([])
  })

  it('depois de mudar o tipo, a importação antiga continua achando os seus registros', () => {
    const all = [at('a', '2026-12-02T16:06:00.100Z', { type: 'COMPETITOR' })]
    expect(recordsOfImport({ ...meta, type: 'COMPETITOR', originalType: 'OWN' }, all)).toHaveLength(1)
  })

  it('a importação grava a origem nos registros criados', () => {
    const r = validateRows(sheet(['X', 'Maringá', '-23.42', '-51.93']), { name: 0, city: 1, latitude: 2, longitude: 3 }, 'COMPETITOR', [])
    expect(buildImport(r, (x) => x.actions[0], false, 'imp9').records[0].importId).toBe('imp9')
  })
})

describe('novidades (CHANGELOG)', () => {
  it('lê versões, datas, introdução, seções e itens', async () => {
    const { parseChangelog } = await import('../src/utils/changelog')
    const { default: md } = await import('../CHANGELOG.md?raw')
    const releases = parseChangelog(md)
    const { version } = (await import('../package.json')).default
    // A primeira versão com data no CHANGELOG é a do package.json (a exibida no topo).
    expect(releases.find((r) => r.date)?.version).toBe(version)
    expect(releases.find((r) => r.version === '1.4.0')?.date).toBe('2026-12-02')
    expect(releases.map((r) => r.version)).toContain('1.0.0')
    expect(releases.find((r) => r.version === '1.4.0')!.sections.map((s) => s.title)).toEqual(['Adicionado', 'Alterado'])
    expect(parseChangelog('# T\n\n## [2.0.0] - 2027-01-01\n\nIntro.\n\n### Corrigido\n\n- Item\n  continua\n')).toEqual([
      { version: '2.0.0', date: '2027-01-01', intro: ['Intro.'], sections: [{ title: 'Corrigido', items: ['Item continua'] }] },
    ])
  })
})

describe('ícones das redes', () => {
  it('sigla automática e chave da rede', async () => {
    const { defaultLabel, brandKey, OWN_KEY, NO_BRAND_KEY, defaultIcon } = await import('../src/services/icons/brandIcons')
    expect(['Droga Raia', 'São João', 'Nissei', 'Pacheco', 'Panvel', 'Drogamais', 'Farmácia Bom Preço'].map(defaultLabel))
      .toEqual(['DR', 'SJ', 'NS', 'PC', 'PN', 'DR', 'BP'])
    expect(brandKey({ type: 'OWN', brand: 'Qualquer' })).toBe(OWN_KEY)
    expect(brandKey({ type: 'COMPETITOR', brand: ' Droga  Raia ' })).toBe('droga raia')
    expect(brandKey({ type: 'COMPETITOR', brand: '' })).toBe(NO_BRAND_KEY)
    // A cor automática não muda entre execuções.
    expect(defaultIcon('nissei', 'Nissei')).toEqual(defaultIcon('nissei', 'Nissei'))
  })
  it('valida o que vem do armazenamento ou do backup; contraste do texto', async () => {
    const { sanitizeIcons, inkFor } = await import('../src/services/icons/brandIcons')
    expect(sanitizeIcons({ a: { color: '#112233', label: 'ABCD', logo: 'data:image/png;base64,x' }, b: { color: 'red', label: 'X' }, c: { color: '#112233', label: 'Y', logo: 'javascript:1' } }))
      .toEqual({ a: { color: '#112233', label: 'ABC', logo: 'data:image/png;base64,x' }, c: { color: '#112233', label: 'Y' } })
    expect(inkFor('#0b7a66')).toBe('#ffffff')
    expect(inkFor('#f2a600')).toBe('#16252d')
  })
})
