import { PRESSURE_LABEL, type Pressure } from '../../constants/analysis'

/** Selo colorido da classificação de pressão competitiva. */
export function PressureBadge({ pressure }: { pressure: Pressure | null }) {
  if (!pressure) return <span className="muted">—</span>
  return <span className={`pressure pressure-${pressure.toLowerCase()}`}>{PRESSURE_LABEL[pressure]}</span>
}

/** Aviso de distâncias imprecisas, com os motivos na dica. */
export function ImpreciseMark({ reasons }: { reasons: string[] }) {
  if (!reasons.length) return null
  return (
    <span className="imprecise" title={`Distâncias podem estar imprecisas:\n${reasons.join('\n')}`} aria-label="Distâncias podem estar imprecisas">
      ⚠
    </span>
  )
}

export const formatMeters = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`)
