import type { AnalysisConfig } from '../../constants/analysis'
import type { StoreAnalysis } from '../../services/analysis/competition'
import { formatMeters, PressureBadge } from './PressureBadge'

interface Props {
  analysis: StoreAnalysis
  config: AnalysisConfig
  showRadii: boolean
  onToggleRadii: (show: boolean) => void
}

const SHOWN = 8

/** Seção "Concorrentes próximos" nos detalhes de uma loja própria. */
export function NearbyPanel({ analysis: a, config, showRadii, onToggleRadii }: Props) {
  const [r1, r2, r3] = config.radii
  return (
    <section className="nearby" aria-labelledby="nearby-title">
      <h3 id="nearby-title">
        Concorrentes próximos <PressureBadge pressure={a.pressure} />
      </h3>
      <p className="muted">
        Pontuação {a.score} · até {formatMeters(r1)}: {a.counts[0]} · até {formatMeters(r2)}: {a.counts[1]} · até {formatMeters(r3)}: {a.counts[2]}
      </p>
      {a.imprecise.length > 0 && <p className="notice warning">Distâncias podem estar imprecisas: {a.imprecise.join('; ')}.</p>}
      <label className="check">
        <input type="checkbox" checked={showRadii} onChange={(e) => onToggleRadii(e.target.checked)} />
        Mostrar raios ({[r1, r2, r3].map(formatMeters).join(', ')})
      </label>
      {a.nearby.length ? (
        <ol className="nearby-list">
          {a.nearby.slice(0, SHOWN).map((n) => (
            <li key={n.establishment.id}>
              <span>{n.establishment.name}<small className="muted block">{n.establishment.brand || 'Sem bandeira'}</small></span>
              <b>{formatMeters(n.meters)}</b>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted">Nenhum concorrente até {formatMeters(r3)}.{a.nearestCompetitor && ` O mais próximo está a ${formatMeters(a.nearestCompetitor.meters)}.`}</p>
      )}
      {a.nearby.length > SHOWN && <p className="muted">E mais {a.nearby.length - SHOWN}. <a href="#/concorrencia">Ver todos em Concorrência</a></p>}
      {a.nearestOwn && <p className="muted">Loja própria mais próxima: {a.nearestOwn.establishment.name}, a {formatMeters(a.nearestOwn.meters)}.</p>}
    </section>
  )
}
