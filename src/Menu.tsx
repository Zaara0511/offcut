import { ReactNode, useEffect, useRef, useState } from 'react'

/** A button that opens a short list of actions. Closes on a choice, a tap elsewhere, or Escape. */
export function Menu({
  label,
  name,
  className = '',
  children,
}: {
  label: ReactNode
  name: string
  className?: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false),
    box = useRef<HTMLDivElement>(null),
    button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
        if (!box.current?.contains(e.target as Node)) setOpen(false)
      },
      key = (e: KeyboardEvent) => {
        if (e.key !== 'Escape') return
        e.stopPropagation()
        setOpen(false)
        button.current?.focus()
      }
    addEventListener('pointerdown', away)
    addEventListener('keydown', key, true)
    return () => {
      removeEventListener('pointerdown', away)
      removeEventListener('keydown', key, true)
    }
  }, [open])
  return (
    <div className={`menu ${className}`} ref={box}>
      <button ref={button} aria-expanded={open} aria-label={name} onClick={() => setOpen(!open)}>
        {label}
      </button>
      {open && (
        <div
          className="menulist"
          onClick={e => {
            // Settings stay open so the change can be seen; actions close the list.
            const at = e.target as Element
            if (at.closest('button') && !at.closest('[data-stay]')) setOpen(false)
          }}
        >
          {children}
        </div>
      )}
    </div>
  )
}
