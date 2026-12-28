import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { t } from './i18n'
import { announce } from './toast'
import { Screen, TIPS, Tip, seenTips, skipTips, tour, useTour } from './tips'

type Box = { x: number; y: number; w: number; h: number }
type Side = 'below' | 'above' | 'right' | 'left'
const GAP = 46,
  EDGE = 12

/** The part of an element that can really be seen: not scrolled away, and not behind the bottom bar. */
function visible(el: Element): Box | null {
  const r = el.getBoundingClientRect()
  let x0 = Math.max(0, r.left),
    y0 = Math.max(0, r.top),
    x1 = Math.min(innerWidth, r.right),
    y1 = Math.min(innerHeight, r.bottom)
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    if (!/auto|scroll|hidden/.test(getComputedStyle(p).overflowY)) continue
    const q = p.getBoundingClientRect()
    x0 = Math.max(x0, q.left)
    y0 = Math.max(y0, q.top)
    x1 = Math.min(x1, q.right)
    y1 = Math.min(y1, q.bottom)
  }
  const bar = document.querySelector('.bar')
  if (bar && !bar.contains(el)) y1 = Math.min(y1, bar.getBoundingClientRect().top)
  return x1 - x0 > 8 && y1 - y0 > 8 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null
}
const find = (tip: Tip) => {
  for (const s of tip.at) {
    const el = document.querySelector(s)
    if (el?.getClientRects().length) return el
  }
  return null
}
/** Where the bubble goes: whichever side of the target has room, trying below first. */
function beside(b: Box, w: number, h: number): { side: Side; x: number; y: number } {
  const side: Side =
      b.y + b.h + GAP + h + EDGE <= innerHeight
        ? 'below'
        : b.y - GAP - h - EDGE >= 0
          ? 'above'
          : b.x - GAP - w - EDGE >= 0
            ? 'left'
            : b.x + b.w + GAP + w + EDGE <= innerWidth
              ? 'right'
              : 'above',
    keep = (v: number, max: number) => Math.max(EDGE, Math.min(max - EDGE, v))
  const x = side === 'left' ? b.x - GAP - w : side === 'right' ? b.x + b.w + GAP : b.x + b.w / 2 - w / 2,
    y = side === 'below' ? b.y + b.h + GAP : side === 'above' ? b.y - GAP - h : b.y + b.h / 2 - h / 2
  return { side, x: keep(x, innerWidth - w), y: keep(y, innerHeight - h) }
}

/**
 * Points at one thing at a time, the first time a screen is opened.
 * Nothing is blocked: using the thing pointed at also moves on to the next tip.
 */
export function Tour({ screen }: { screen: Screen }) {
  const { off, run } = useTour(),
    // Decided once for each visit, so marking the screen as seen doesn't close its own tips.
    [show, setShow] = useState(() => !tour().seen.includes(screen)),
    [n, setN] = useState(0)
  useEffect(() => {
    if (!run) return
    setShow(!tour().seen.includes(screen))
    setN(0)
  }, [run])
  const tips: Tip[] = TIPS[screen]
  if (off || !show || n >= tips.length) return null
  return <Bubble key={`${run} ${n}`} tip={tips[n]} n={n} of={tips.length} screen={screen} next={() => setN(n + 1)} />
}

function Bubble({ tip, n, of, screen, next }: { tip: Tip; n: number; of: number; screen: Screen; next: () => void }) {
  const card = useRef<HTMLDivElement>(null),
    [box, setBox] = useState<Box | null>(null),
    [size, setSize] = useState({ w: 300, h: 130 }),
    onward = useRef(next),
    up = !!box,
    text = t(tip.say)
  onward.current = next
  // The target can move, scroll, or be drawn late, so it is followed rather than measured once.
  useEffect(() => {
    let frame = 0,
      was = '',
      brought = false,
      pressed = false
    const began = performance.now()
    const look = () => {
      frame = requestAnimationFrame(look)
      const el = find(tip)
      if (!el && !tip.wait && performance.now() - began > 1500) return onward.current()
      if (el && !brought) {
        brought = true
        el.scrollIntoView({ block: 'nearest' })
      }
      // Out of the way of an open menu, a question, or a piece being dragged.
      const b = el && !pressed && !document.querySelector('.menulist, dialog[open]') ? visible(el) : null,
        is = b ? [b.x, b.y, b.w, b.h].map(Math.round).join() : ''
      if (is !== was) {
        was = is
        setBox(b)
      }
    }
    look()
    const mine = (e: Event) => tip.at.some(s => (e.target as Element).closest?.(s)),
      down = (e: Event) => {
        pressed = mine(e)
      },
      done = () => {
        if (pressed) onward.current()
        pressed = false
      },
      cancel = () => {
        pressed = false
      },
      key = (e: KeyboardEvent) => {
        if (e.key !== 'Escape' || !was) return
        e.stopPropagation()
        skipTips()
      }
    addEventListener('pointerdown', down, true)
    addEventListener('pointerup', done)
    addEventListener('pointercancel', cancel)
    addEventListener('keydown', key, true)
    return () => {
      cancelAnimationFrame(frame)
      removeEventListener('pointerdown', down, true)
      removeEventListener('pointerup', done)
      removeEventListener('pointercancel', cancel)
      removeEventListener('keydown', key, true)
    }
  }, [])
  useEffect(() => {
    if (!up) return
    seenTips(screen)
    announce(text, true)
  }, [up])
  useLayoutEffect(() => {
    const c = card.current
    if (c) setSize({ w: c.offsetWidth, h: c.offsetHeight })
  }, [up, text])
  if (!box) return null
  const { side, x, y } = beside(box, size.w, size.h),
    mid = (from: number, len: number, a: number, b: number) => Math.max(a + 24, Math.min(b - 24, from + len / 2)),
    upright = side === 'below' || side === 'above',
    // The arrow sits in the gap, with its tip on the target.
    ax = upright ? mid(box.x, box.w, x, x + size.w) : side === 'left' ? box.x - GAP / 2 : box.x + box.w + GAP / 2,
    ay = !upright ? mid(box.y, box.h, y, y + size.h) : side === 'above' ? box.y - GAP / 2 : box.y + box.h + GAP / 2
  return (
    <div className="tour">
      <div className="spot" style={{ left: box.x - 5, top: box.y - 5, width: box.w + 10, height: box.h + 10 }} />
      <div className={`pointer to-${side}`} style={{ left: ax, top: ay }}>
        <svg viewBox="0 0 24 32" aria-hidden="true">
          <path d="M12 30V4M3 13L12 3L21 13" />
        </svg>
      </div>
      <div ref={card} className="tipcard" role="dialog" aria-label={t('tour.show')} style={{ left: x, top: y }}>
        <p>{text}</p>
        <div>
          <button className="skiptips" onClick={skipTips}>
            {t('tour.skip')}
          </button>
          {of > 1 && (
            <span>
              {n + 1}/{of}
            </span>
          )}
          <button className="nexttip" onClick={next}>
            {t(n + 1 < of ? 'tour.go' : 'tour.done')}
          </button>
        </div>
      </div>
    </div>
  )
}
