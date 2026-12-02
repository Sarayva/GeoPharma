/**
 * Ligação filial da planilha de vendas -> loja própria do cadastro. Calculada em memória a cada
 * mudança; só as decisões manuais são gravadas. Ordem: manual, código, nome igual, nome parecido.
 */
import type { Establishment } from '../../types/establishment'
import { IGNORE_BRANCH, type SalesLinks } from '../../types/sales'
import { compareText, normalize } from '../../utils/text'

export type LinkSource = 'manual' | 'code' | 'name' | 'similar' | 'auto-ignored' | 'none'

export const LINK_SOURCE_LABEL: Record<LinkSource, string> = {
  manual: 'Escolhida manualmente',
  code: 'Pelo código',
  name: 'Pelo nome',
  similar: 'Nome parecido: confira',
  'auto-ignored': 'Depósito: fora das análises',
  none: 'Sem loja ligada',
}

export interface Branch {
  branch: string
  name: string
}

export interface BranchMatch extends Branch {
  storeId: string | null
  /** Não é loja (depósito etc.): fica fora de todos os totais. */
  ignored: boolean
  source: LinkSource
}

/** "006 - BORBA GATO" -> "BORBA GATO" */
export const stripBranchCode = (name: string) => name.replace(/^\s*\d+\s*[-–.]\s*/, '').trim()

const STOPWORDS = new Set(['av', 'avenida', 'r', 'rua', 'loja', 'filial', 'farmacia', 'farmacias', 'drogaria', 'fsp', 'de', 'da', 'do', 'dos', 'das', 'e'])

function tokens(name: string): string[] {
  return normalize(stripBranchCode(name)).split(' ').filter((t) => t && !/^\d+$/.test(t) && !STOPWORDS.has(t))
}

/** Distância de edição limitada a 1 (troca, inclusão ou exclusão de uma letra). */
function withinOneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1)
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1)
}

const sameToken = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 5 && withinOneEdit(a, b))

/**
 * Semelhança entre nomes: exige que todas as palavras do nome mais curto apareçam no outro
 * ("Gastão" em "GASTAO VIDIGAL"; "Texeira Mendes" em "TEIXEIRA MENDES"). 0 = não combina.
 */
export function nameSimilarity(a: string, b: string): number {
  const [x, y] = [tokens(a), tokens(b)]
  if (!x.length || !y.length) return 0
  const [short, long] = x.length <= y.length ? [x, y] : [y, x]
  if (!short.every((t) => long.some((u) => sameToken(t, u)))) return 0
  return short.length / long.length
}

/** Código curto da loja (até 6 dígitos); CNPJ não serve para comparar com a filial. */
function storeBranchCode(e: Establishment): string {
  const t = e.externalCode.trim()
  return /^\d{1,6}$/.test(t) ? String(Number(t)) : ''
}

const compact = (name: string) => normalize(name).replace(/ /g, '')

const DEPOSIT = /\b(deposito|cd|centro de distribuicao|almoxarifado|escritorio|administrativo)\b/

export function matchBranches(branches: Branch[], stores: Establishment[], manual: SalesLinks): Map<string, BranchMatch> {
  const own = stores.filter((e) => e.type === 'OWN')
  const known = new Set(own.map((e) => e.id))
  const result = new Map<string, BranchMatch>()
  const taken = new Set<string>()
  const link = (b: Branch, storeId: string | null, source: LinkSource, ignored = false) => {
    result.set(b.branch, { ...b, storeId, ignored, source })
    if (storeId) taken.add(storeId)
  }
  const open = () => branches.filter((b) => !result.has(b.branch))
  const free = () => own.filter((e) => !taken.has(e.id))

  for (const b of branches) {
    const choice = manual[b.branch]
    if (choice === IGNORE_BRANCH) link(b, null, 'manual', true)
    else if (choice && known.has(choice)) link(b, choice, 'manual')
  }
  const isDeposit = (b: Branch) => DEPOSIT.test(normalize(stripBranchCode(b.name)))
  for (const b of open()) if (isDeposit(b)) link(b, null, 'auto-ignored', true)
  for (const b of open()) {
    const hits = free().filter((e) => storeBranchCode(e) === b.branch)
    if (hits.length === 1) link(b, hits[0].id, 'code')
  }
  for (const b of open()) {
    // Sem espaços: "24HORAS" = "24 Horas".
    const key = compact(stripBranchCode(b.name))
    const hits = free().filter((e) => compact(e.name) === key)
    if (hits.length === 1) link(b, hits[0].id, 'name')
  }
  // Nome parecido: pares do mais parecido ao menos; empate na mesma filial fica para decisão manual.
  const pairs = open().flatMap((b) => free().map((e) => ({ b, e, score: nameSimilarity(b.name, e.name) }))).filter((p) => p.score > 0)
  pairs.sort((p, q) => q.score - p.score || compareText(p.b.name, q.b.name))
  for (const p of pairs) {
    if (result.has(p.b.branch) || taken.has(p.e.id)) continue
    const tie = pairs.some((q) => q !== p && q.score === p.score && !taken.has(q.e.id) &&
      ((q.b.branch === p.b.branch) || (q.e.id === p.e.id && !result.has(q.b.branch))))
    if (!tie) link(p.b, p.e.id, 'similar')
  }
  for (const b of open()) link(b, null, 'none')
  return result
}
