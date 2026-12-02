/** Configuração da análise de concorrência. Ajustável na tela; não é gravada. */
export interface AnalysisConfig {
  /** Raios R1, R2 e R3, em metros, crescentes. */
  radii: [number, number, number]
  /** Pesos de cada faixa: até R1, entre R1 e R2, entre R2 e R3. */
  weights: [number, number, number]
  /** tercis: classes relativas entre as lojas analisadas; fixed: limites fixos de pontuação. */
  method: 'tercis' | 'fixed'
  /** Usado pelo método fixo (e quando há menos de 3 lojas): pontuação mínima de cada classe. */
  fixedLimits: { high: number; medium: number }
}

export const DEFAULT_ANALYSIS: AnalysisConfig = {
  radii: [300, 500, 1000],
  weights: [3, 2, 1],
  method: 'tercis',
  fixedLimits: { high: 20, medium: 8 },
}

export type Pressure = 'HIGH' | 'MEDIUM' | 'LOW'

export const PRESSURE_LABEL: Record<Pressure, string> = { HIGH: 'Alta', MEDIUM: 'Média', LOW: 'Baixa' }
