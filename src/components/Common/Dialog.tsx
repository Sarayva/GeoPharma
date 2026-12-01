import { useEffect, useRef, type ReactNode } from 'react'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}

/** Modal nativo: foco preso, Esc fecha. Só existe enquanto está aberto. */
export function Dialog({ title, onClose, children, wide }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current
    if (el && !el.open) el.showModal()
    return () => el?.close()
  }, [])
  return (
    <dialog ref={ref} className={wide ? 'wide' : ''} aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose() }}>
      <h2>{title}</h2>
      {children}
    </dialog>
  )
}
