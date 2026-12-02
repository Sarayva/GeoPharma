import { useState } from 'react'
import { growth, type MonthPoint } from '../../services/sales/aggregate'
import { formatMonth, MONTH_SHORT, monthNumber, yearOf } from '../../services/sales/periods'
import { formatMoney, formatMoneyShort } from '../../utils/text'
import { Change } from './SalesKpis'

interface Props {
  points: MonthPoint[]
  /** Nomes das séries na legenda: período atual e o de comparação. */
  currentLabel: string
  previousLabel: string | null
}

const W = 720
const H = 240
const M = { top: 12, right: 8, bottom: 26, left: 62 }

/** Teto "redondo" do eixo: 1, 2, 2,5 ou 5 × potência de 10. */
function niceMax(v: number): number {
  if (v <= 0) return 1
  const p = 10 ** Math.floor(Math.log10(v))
  return ([1, 2, 2.5, 5, 10].find((s) => s * p >= v) ?? 10) * p
}

/** Coluna com o topo arredondado (4 px) e a base reta. */
function bar(x: number, y: number, w: number, h: number): string {
  if (h <= 0) return ''
  const r = Math.min(4, h, w / 2)
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`
}

/** Venda mês a mês: colunas do período atual ao lado do mês correspondente da comparação. */
export function MonthlyChart({ points, currentLabel, previousLabel }: Props) {
  const [hover, setHover] = useState<number | null>(null)
  if (!points.length) return null
  const paired = previousLabel !== null
  const max = niceMax(Math.max(...points.flatMap((p) => [p.revenue, p.previousRevenue ?? 0])))
  const plotW = W - M.left - M.right
  const plotH = H - M.top - M.bottom
  const band = plotW / points.length
  const barW = Math.max(3, Math.min(24, ((band * 0.72) - (paired ? 2 : 0)) / (paired ? 2 : 1)))
  const y = (v: number) => M.top + plotH - (v / max) * plotH
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max)
  const multiYear = new Set(points.map((p) => yearOf(p.month))).size > 1
  const step = points.length > 12 ? 2 : 1
  const label = (m: string) => (multiYear ? `${MONTH_SHORT[monthNumber(m) - 1]}/${String(yearOf(m)).slice(2)}` : MONTH_SHORT[monthNumber(m) - 1])
  const tip = hover === null ? null : points[hover]

  return (
    <figure className="chart">
      {paired && (
        <div className="legend" aria-hidden="true">
          <span><i className="swatch s1" />{currentLabel}</span>
          <span><i className="swatch s2" />{previousLabel}</span>
        </div>
      )}
      <div className="chart-area" onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Venda líquida mês a mês, ${currentLabel}${paired ? ` comparado com ${previousLabel}` : ''}. Valores na tabela abaixo.`}>
          {ticks.map((t) => (
            <g key={t}>
              <line className="grid" x1={M.left} x2={W - M.right} y1={y(t)} y2={y(t)} />
              <text className="axis" x={M.left - 8} y={y(t) + 4} textAnchor="end">{t === 0 ? '0' : formatMoneyShort(t).replace('R$ ', '')}</text>
            </g>
          ))}
          {points.map((p, i) => {
            const cx = M.left + band * i + band / 2
            const x1 = paired ? cx - barW - 1 : cx - barW / 2
            return (
              <g key={p.month}>
                {hover === i && <rect className="hover-band" x={M.left + band * i} y={M.top} width={band} height={plotH} />}
                <path className="bar s1" d={bar(x1, y(p.revenue), barW, y(0) - y(p.revenue))} />
                {paired && p.previousRevenue !== null && <path className="bar s2" d={bar(cx + 1, y(p.previousRevenue), barW, y(0) - y(p.previousRevenue))} />}
                {i % step === 0 && <text className="axis" x={cx} y={H - 8} textAnchor="middle">{label(p.month)}</text>}
                <rect className="hit" x={M.left + band * i} y={M.top} width={band} height={plotH + M.bottom}
                  onMouseEnter={() => setHover(i)} />
              </g>
            )
          })}
          <line className="baseline" x1={M.left} x2={W - M.right} y1={y(0)} y2={y(0)} />
        </svg>
        {tip && hover !== null && (
          <div className="chart-tip" style={{ left: `${((M.left + band * hover + band / 2) / W) * 100}%` }}>
            <strong>{formatMonth(tip.month)}</strong>
            <span><i className="swatch s1" />{formatMoney(tip.revenue)}</span>
            {paired && tip.previousMonth && (
              <>
                <span><i className="swatch s2" />{formatMonth(tip.previousMonth)}: {formatMoney(tip.previousRevenue ?? 0)}</span>
                <span>Variação: <Change value={growth(tip.revenue, tip.previousRevenue)} /></span>
              </>
            )}
          </div>
        )}
      </div>
      <details>
        <summary>Ver tabela</summary>
        <div className="table-wrap">
          <table className="competition">
            <thead>
              <tr><th>Mês</th><th className="num">Venda líquida</th>{paired && <><th>Comparado com</th><th className="num">Venda</th><th className="num">Variação</th></>}</tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.month}>
                  <td>{formatMonth(p.month)}</td>
                  <td className="num">{formatMoney(p.revenue)}</td>
                  {paired && (
                    <>
                      <td>{p.previousMonth ? formatMonth(p.previousMonth) : '—'}</td>
                      <td className="num">{p.previousRevenue === null ? '—' : formatMoney(p.previousRevenue)}</td>
                      <td className="num"><Change value={growth(p.revenue, p.previousRevenue)} /></td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  )
}
