import type { BrickSummary } from '../../services/analysis/brickSummary'
import { formatNumber } from '../../utils/text'

/** Aba "Por brick": lojas FSP, concorrentes por bandeira, participação e pontuação média. */
export function BrickTable({ rows }: { rows: BrickSummary[] }) {
  const brands = [...new Set(rows.flatMap((r) => Object.keys(r.competitorsByBrand)))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const fmt = (n: number | null, digits = 1) => (n === null ? '—' : n.toLocaleString('pt-BR', { maximumFractionDigits: digits, minimumFractionDigits: digits }))
  if (!rows.length) return <p className="empty">Os bricks ainda não foram carregados.</p>
  return (
    <div className="table-wrap">
      <table className="competition">
        <thead>
          <tr>
            <th>Brick</th>
            <th className="num">Lojas FSP</th>
            <th className="num">Concorrentes</th>
            {brands.map((b) => <th key={b} className="num">{b}</th>)}
            <th className="num">Participação FSP</th>
            <th className="num">Pontuação média FSP</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.code}>
              <td>{r.code === '—' ? r.label : `${r.code} – ${r.label}`}</td>
              <td className="num"><strong>{formatNumber(r.own)}</strong></td>
              <td className="num">{formatNumber(r.competitors)}</td>
              {brands.map((b) => <td key={b} className="num">{r.competitorsByBrand[b] ?? 0}</td>)}
              <td className="num">{r.share === null ? '—' : `${fmt(r.share)}%`}</td>
              <td className="num">{fmt(r.meanScore)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
