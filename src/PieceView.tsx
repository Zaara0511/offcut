import { useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { Pin } from './art'
import { Piece } from './data'
import { Pt, innerPoint, inside, toPath } from './geometry'
import { Part } from './garments'
import { t } from './i18n'
import { labelFor } from './label'
import { Status } from './layout'

/** u = one hundredth of the visible mat width, so pins and labels stay the same size on screen. */
type Props = {
  p: Piece
  part: Part
  /** What the piece is called, in the chosen language. */
  name: string
  world: Pt[]
  u: number
  /** How high the name is written, in centimetres of cloth. */
  type: number
  grain: number
  status: Status
  selected: boolean
  dim: boolean
  held: boolean
  order: number
  from?: { dx: number; dy: number }
  onDown: (e: React.PointerEvent) => void
  onFocus: () => void
}

export function PieceView({
  p,
  part,
  name,
  world,
  u,
  type,
  grain,
  status,
  selected,
  dim,
  held,
  order,
  from,
  onDown,
  onFocus,
}: Props) {
  const slide = useRef<SVGGElement>(null),
    pin = useRef<SVGGElement>(null)
  const d = toPath(part.poly),
    mid = innerPoint(world),
    pinned = status === 'ok' && !held
  const label = labelFor(name, world, mid, type),
    line = label && !label.upright && label.lines.length === 1
  // Beside the name, or past the end of one that runs up the piece.
  const spots: Pt[] = label?.upright
    ? [[mid[0] - u, mid[1] - label.w / 2 - 1.5 * u]]
    : ([
        [mid[0] - u, mid[1] - 5.2 * u],
        [mid[0] - 5.3 * u, mid[1] - 2.9 * u],
        [mid[0] - 8 * u, mid[1] - 1.4 * u],
      ].filter((_, i) => line || !i) as Pt[])
  const pinAt = label ? spots.find(v => inside(v, world)) : mid
  // The arrow lies along the length of the cloth.
  const a = (grain * Math.PI) / 180,
    along = (n: number, side = 0): Pt =>
      grain ? [mid[0] - 2.5 * u + n * u, mid[1] + 2.2 * u + side * u] : [mid[0] + side * u, mid[1] + 2 * u + n * u]
  const tip = along(5),
    show =
      line &&
      !part.anyWay &&
      Math.abs(Math.cos((p.rot * Math.PI) / 180 - a)) > 0.999 &&
      [along(0), along(5.8)].every(v => inside(v, world))

  // A near miss slides into its corrected position.
  useLayoutEffect(() => {
    if (!from) return
    const tween = gsap.fromTo(
      slide.current,
      { x: from.dx, y: from.dy },
      { x: 0, y: 0, duration: 0.35, ease: 'back.out(2)' },
    )
    return () => {
      tween.progress(1).kill()
    }
  }, [from])
  // The pin drops each time a piece comes to rest somewhere it can be cut.
  useLayoutEffect(() => {
    if (!pinned || !pin.current) return
    const tween = gsap.from(pin.current, {
      y: -14,
      opacity: 0,
      duration: 0.32,
      ease: 'power3.in',
      delay: Math.min(order, 10) * 0.035,
    })
    return () => {
      tween.progress(1).kill()
    }
  }, [pinned])

  return (
    <g
      className={`piece s-${status} ${selected ? 'sel' : ''} ${held ? 'held' : ''} ${dim ? 'dim' : ''}`}
      data-id={p.id}
      tabIndex={0}
      role="button"
      aria-pressed={selected}
      aria-label={`${name}, ${t(`status.${status}`)}`}
      onPointerDown={onDown}
      onFocus={onFocus}
    >
      <g ref={slide}>
        <g className="lay" style={{ transform: `translate(${p.x}px,${p.y}px)` }}>
          <path
            className="shade"
            d={d}
            style={{ transform: `translate(${0.5 * u}px,${0.8 * u}px) rotate(${p.rot}deg) scaleX(${p.flip ? -1 : 1})` }}
          />
          <g className="turn" style={{ transform: `rotate(${p.rot}deg) scaleX(${p.flip ? -1 : 1})` }}>
            <path className="paper" d={d} />
            <path className="stitch" d={toPath(part.stitch)} />
            {part.darts.map((l, i) => (
              <path key={i} className="dart" d={'M' + l.map(v => v.join(' ')).join('L')} />
            ))}
          </g>
        </g>
        {show && (
          <path
            className="grain"
            d={`M${along(0).join(' ')}L${tip.join(' ')}M${along(4.1, -0.7).join(' ')}L${tip.join(' ')}L${along(4.1, 0.7).join(' ')}`}
          />
        )}
        {label && (
          <text
            transform={`translate(${mid[0]} ${mid[1]})${label.upright ? ' rotate(-90)' : ''}`}
            style={{ fontSize: `${type}px` }}
          >
            {label.lines.map((s, i) => (
              <tspan key={i} x="0" y={(0.34 + (i - (label.lines.length - 1) / 2) * 1.05) * type}>
                {s}
              </tspan>
            ))}
          </text>
        )}
        {pinned && pinAt && (
          <g className="pin" transform={`translate(${pinAt[0]} ${pinAt[1]}) scale(${label ? u : u * 0.75})`}>
            <g ref={pin}>
              <Pin />
            </g>
          </g>
        )}
      </g>
    </g>
  )
}
