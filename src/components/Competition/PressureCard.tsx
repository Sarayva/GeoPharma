import type { AnalysisConfig, Pressure } from '../../constants/analysis'
import { useCompetition } from '../../hooks/useCompetition'
import type { Establishment } from '../../types/establishment'
import { formatNumber } from '../../utils/text'
import { PressureBadge } from './PressureBadge'

/** Dashboard: lojas em Alta / Média / Baixa pressão e sem concorrente até R3. */
export function PressureCard({ items, config }: { items: Establishment[]; config: AnalysisConfig }) {
  const { results } = useCompetition(items, config)
  if (!results.length) return null
  const count = (p: Pressure) => results.filter((r) => r.pressure === p).length
  const none = results.filter((r) => r.counts[2] === 0).length
  return (
    <section className="card pressure-card" aria-labelledby="pressure-title">
      <h2 id="pressure-title">Pressão competitiva</h2>
      <div className="pressure-links">
        {(['HIGH', 'MEDIUM', 'LOW'] as const).map((p) => (
          <a key={p} href={`#/concorrencia?classe=${p}`} data-testid={`pressure-${p}`}>
            <strong>{formatNumber(count(p))}</strong> <PressureBadge pressure={p} />
          </a>
        ))}
        <a href="#/concorrencia?sem-concorrente" data-testid="pressure-none">
          <strong>{formatNumber(none)}</strong> <span className="muted">sem concorrente até {config.radii[2] >= 1000 ? `${config.radii[2] / 1000} km` : `${config.radii[2]} m`}</span>
        </a>
      </div>
      <p className="muted">{formatNumber(results.length)} lojas próprias analisadas. Clique para ver a lista.</p>
    </section>
  )
}
