/** Normaliza para comparação: sem acentos, minúsculas, espaços e pontuação unificados. */
export function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const collator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true })
export const compareText = (a: string, b: string) => collator.compare(a, b)

export const formatNumber = (n: number) => n.toLocaleString('pt-BR')

export function plural(n: number, one: string, many: string): string {
  return `${formatNumber(n)} ${n === 1 ? one : many}`
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

/** dd/mm/aaaa */
export function formatDate(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('pt-BR')
}

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** R$ inteiro: "R$ 1.830.590". */
export const formatMoney = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })

/** R$ com centavos: "R$ 99,79" (ticket médio). */
export const formatMoneyCents = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

/** R$ abreviado: "R$ 340,9 mi", "R$ 812 mil". */
export function formatMoneyShort(n: number): string {
  const abs = Math.abs(n)
  const f = (v: number, d: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: d })
  if (abs >= 1e6) return `R$ ${f(n / 1e6, 1)} mi`
  if (abs >= 1e3) return `R$ ${f(n / 1e3, 0)} mil`
  return `R$ ${f(n, 0)}`
}

/** Fração como %: 0,3265 -> "32,7%". */
export const formatPercent = (x: number, digits = 1) =>
  `${(x * 100).toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })}%`

/** Variação com sinal: 0,085 -> "+8,5%"; -0,02 -> "−2,0%". */
export const formatChange = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${formatPercent(Math.abs(x))}`
