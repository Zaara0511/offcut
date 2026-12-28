import { RefObject, useLayoutEffect, useRef, useState } from 'react'
import { Pt, bounds } from './geometry'
import { t } from './i18n'

type Props = {
  svg: RefObject<SVGSVGElement | null>
  /** The outline of the chosen piece, on the cloth. */
  world: Pt[]
  /** What the piece is called. Small pieces have no room for it on the cloth. */
  name: string
  onTurn: (by: number) => void
  onFlip: () => void
  onRemove: () => void
}
/** Turn, Flip and Remove, floating beside the chosen piece. */
export function PieceTools({ svg, world, name, onTurn, onFlip, onRemove }: Props) {
  const box = useRef<HTMLDivElement>(null),
    [at, setAt] = useState<{ x: number; y: number } | null>(null)
  useLayoutEffect(() => {
    const place = () => {
      const s = svg.current,
        me = box.current,
        m = s?.getScreenCTM()
      if (!s || !me || !m) return
      const home = (me.offsetParent as HTMLElement).getBoundingClientRect(),
        b = bounds(world),
        left = b.x0 * m.a + m.e - home.left,
        right = b.x1 * m.a + m.e - home.left,
        top = b.y0 * m.d + m.f - home.top,
        bottom = b.y1 * m.d + m.f - home.top,
        w = me.offsetWidth,
        h = me.offsetHeight,
        gap = 8
      // Above the piece if there is room, else below, else just inside its top edge.
      const y =
        top - h - gap >= 0 ? top - h - gap : bottom + gap + h <= home.height ? bottom + gap : Math.max(0, top + gap)
      setAt({ x: Math.max(4, Math.min(home.width - w - 4, (left + right) / 2 - w / 2)), y })
    }
    place()
    const ro = new ResizeObserver(place)
    if (svg.current) ro.observe(svg.current)
    return () => ro.disconnect()
  }, [world, name])
  return (
    <div
      ref={box}
      className="piecetools"
      role="toolbar"
      aria-label={t('tools.piece')}
      style={at ? { transform: `translate(${at.x}px, ${at.y}px)` } : { visibility: 'hidden' }}
    >
      <b>{name}</b>
      <button onClick={() => onTurn(-15)}>
        <Arc /> <span>{t('tools.left')}</span>
      </button>
      <button onClick={() => onTurn(15)}>
        <Arc right /> <span>{t('tools.right')}</span>
      </button>
      <button onClick={onFlip}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3V21" strokeDasharray="3 2.5" />
          <path d="M9 6L3 18H9ZM15 6L21 18H15Z" />
        </svg>
        <span>{t('tools.flip')}</span>
      </button>
      <button onClick={onRemove} aria-label={t('tools.remove')} title={t('tools.remove')}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 5L19 19M19 5L5 19" />
        </svg>
        <span>{t('tools.remove.short')}</span>
      </button>
    </div>
  )
}
const Arc = ({ right }: { right?: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <g transform={right ? 'translate(24 0) scale(-1 1)' : undefined}>
      <path d="M5 9A8 8 0 1 1 4 14M5 3V9H11" />
    </g>
  </svg>
)
