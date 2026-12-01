import { TYPE_LABEL } from '../../constants/establishment'
import type { EstablishmentType } from '../../types/establishment'

/** Símbolo do tipo (mesma forma e cor do marcador), usado em todas as telas. */
export function TypeMark({ type, label = true }: { type: EstablishmentType; label?: boolean }) {
  return (
    <span className="type-mark">
      <svg viewBox="0 0 20 20" aria-hidden="true">
        {type === 'OWN' ? (
          <>
            <circle cx="10" cy="10" r="9" fill="var(--own)" />
            <path d="M8.500 5h3v3.500H15v3h-3.500V15h-3v-3.500H5v-3h3.500z" fill="#fff" />
          </>
        ) : (
          <>
            <path d="M10 .8 19.200 10 10 19.200 .8 10z" fill="var(--competitor)" />
            <circle cx="10" cy="10" r="2.800" fill="#fff" />
          </>
        )}
      </svg>
      {label && TYPE_LABEL[type]}
    </span>
  )
}
