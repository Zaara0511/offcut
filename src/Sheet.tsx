import { ReactNode, useEffect, useState } from 'react'

type Props = {
  /** Read out as the name of this part of the page. */
  label: string
  /** The one line that always shows on a phone. */
  line: ReactNode
  /** Opens or closes the sheet whenever this changes. The person can still change it. */
  open: boolean
  /** Out of the way, while a piece is dragged from it. */
  away?: boolean
  children: ReactNode
}
/** The yellow ticket. On phones it is a sheet at the bottom that opens and closes, so the cloth stays in view. */
export function Sheet({ label, line, open: want, away, children }: Props) {
  const [open, setOpen] = useState(want)
  useEffect(() => setOpen(want), [want])
  return (
    <aside className={`ticket ${open && !away ? 'open' : ''}`} aria-label={label}>
      <button className="handle" aria-expanded={open} aria-controls="sheetbody" onClick={() => setOpen(!open)}>
        <span>{line}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 16L12 8L20 16" />
        </svg>
      </button>
      <div className="sheetbody" id="sheetbody">
        <div>{children}</div>
      </div>
    </aside>
  )
}
