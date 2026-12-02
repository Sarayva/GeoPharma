import { DEFAULT_ANALYSIS, type AnalysisConfig } from '../../constants/analysis'

interface Props {
  config: AnalysisConfig
  onChange: (c: AnalysisConfig) => void
}

const num = (v: string, fallback: number) => (Number.isFinite(Number(v)) && v.trim() !== '' ? Number(v) : fallback)

/** Raios, pesos e método de classificação. Valem até recarregar a página; não são gravados. */
export function AnalysisSettings({ config, onChange }: Props) {
  const setRadius = (i: number, v: string) => {
    const radii = [...config.radii] as AnalysisConfig['radii']
    radii[i] = Math.max(1, num(v, radii[i]))
    // Mantém os raios crescentes.
    if (radii[0] < radii[1] && radii[1] < radii[2]) onChange({ ...config, radii })
  }
  const setWeight = (i: number, v: string) => {
    const weights = [...config.weights] as AnalysisConfig['weights']
    weights[i] = Math.max(0, num(v, weights[i]))
    onChange({ ...config, weights })
  }
  const changed = JSON.stringify(config) !== JSON.stringify(DEFAULT_ANALYSIS)
  return (
    <details className="card settings">
      <summary>Parâmetros: raios {config.radii.join(' / ')} m · pesos {config.weights.join(' / ')} · {config.method === 'tercis' ? 'tercis' : 'limites fixos'}{changed ? ' (alterados)' : ''}</summary>
      <div className="filter-bar">
        {(['R1', 'R2', 'R3'] as const).map((label, i) => (
          <label key={label} className="field">
            <span>{label} (m)</span>
            <input type="number" min={1} step={50} defaultValue={config.radii[i]} key={config.radii[i]} onBlur={(e) => setRadius(i, e.target.value)} />
          </label>
        ))}
        {(['Peso até R1', 'Peso R1–R2', 'Peso R2–R3'] as const).map((label, i) => (
          <label key={label} className="field">
            <span>{label}</span>
            <input type="number" min={0} step={1} value={config.weights[i]} onChange={(e) => setWeight(i, e.target.value)} />
          </label>
        ))}
        <label className="field">
          <span>Classificação</span>
          <select value={config.method} onChange={(e) => onChange({ ...config, method: e.target.value as AnalysisConfig['method'] })}>
            <option value="tercis">Tercis entre as lojas</option>
            <option value="fixed">Limites fixos</option>
          </select>
        </label>
        {config.method === 'fixed' && (
          <>
            <label className="field">
              <span>Alta a partir de</span>
              <input type="number" min={0} value={config.fixedLimits.high} onChange={(e) => onChange({ ...config, fixedLimits: { ...config.fixedLimits, high: num(e.target.value, config.fixedLimits.high) } })} />
            </label>
            <label className="field">
              <span>Média a partir de</span>
              <input type="number" min={0} value={config.fixedLimits.medium} onChange={(e) => onChange({ ...config, fixedLimits: { ...config.fixedLimits, medium: num(e.target.value, config.fixedLimits.medium) } })} />
            </label>
          </>
        )}
      </div>
      <p className="muted">
        Pontuação = {config.weights[0]} × concorrentes até {config.radii[0]} m + {config.weights[1]} × entre {config.radii[0]} e {config.radii[1]} m + {config.weights[2]} × entre {config.radii[1]} e {config.radii[2]} m.
        Os ajustes valem até recarregar a página.
      </p>
      <button disabled={!changed} onClick={() => onChange(DEFAULT_ANALYSIS)}>Restaurar padrão</button>
    </details>
  )
}
