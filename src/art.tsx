// PLACEHOLDER ART. Swap the shapes in this file for your own drawings.
// Keep the same component names and origins and nothing else needs to change.
import { forwardRef } from 'react'
import { Cloth } from './data'
import { garment, sizeOf } from './garments'
import { bounds, pathToPoly, toPath, centre } from './geometry'

export const Fabrics = ({ cloths }: { cloths: Cloth[] }) => (
  <defs>
    {cloths.map(
      c =>
        c.photo && (
          <pattern
            key={c.id}
            id={c.fabric}
            patternUnits="userSpaceOnUse"
            x={c.photo.x}
            y={c.photo.y}
            width={c.photo.w}
            height={c.photo.h}
          >
            <image href={c.photo.img} width={c.photo.w} height={c.photo.h} preserveAspectRatio="none" />
          </pattern>
        ),
    )}
    <pattern id="print" width="5.4" height="5.4" patternUnits="userSpaceOnUse">
      <rect width="5.4" height="5.4" fill="#26327f" />
      <g fill="#8f9be6">
        {[
          [1.35, 1.35],
          [4.05, 4.05],
        ].map(([x, y]) =>
          [
            [0, -0.6],
            [0, 0.6],
            [-0.6, 0],
            [0.6, 0],
          ].map(([a, b]) => <circle key={`${x}${a}${b}`} cx={x + a} cy={y + b} r=".45" />),
        )}
      </g>
      <circle cx="1.35" cy="1.35" r=".3" fill="#ffd02e" />
      <circle cx="4.05" cy="4.05" r=".3" fill="#ffd02e" />
      <path d="M3.75 1.35h.6M4.05 1.05v.6M1.05 4.05h.6M1.35 3.75v.6" stroke="#5a68c4" strokeWidth=".22" />
    </pattern>
    <pattern id="stripe" width="4.8" height="4.8" patternUnits="userSpaceOnUse">
      <rect width="4.8" height="4.8" fill="#e5386d" />
      <path d="M1.2 0v4.8" stroke="#ffc9d6" strokeWidth=".9" />
      <path d="M3.4 0v4.8" stroke="#a81c4a" strokeWidth=".35" />
      <path d="M1.2 .8v3.2" stroke="#ffd02e" strokeWidth=".3" strokeDasharray=".8 .8" />
    </pattern>
    <pattern id="dot" width="7" height="7" patternUnits="userSpaceOnUse">
      <rect width="7" height="7" fill="#5563c1" />
      <g fill="#fff6f2">
        <circle cx="1.75" cy="1.75" r=".5" />
        <circle cx="5.25" cy="5.25" r=".5" />
      </g>
      <path d="M5.25 .9v1.7M4.4 1.75h1.7M1.75 4.4v1.7M.9 5.25h1.7" stroke="#8f9be6" strokeWidth=".35" />
    </pattern>
    <pattern id="check" width="6" height="6" patternUnits="userSpaceOnUse">
      <rect width="6" height="6" fill="#ffd02e" />
      <path d="M0 1.5h6M1.5 0v6" stroke="#e59a12" strokeWidth="1.8" opacity=".65" />
      <path d="M0 4.5h6M4.5 0v6" stroke="#0d5a48" strokeWidth=".3" />
    </pattern>
  </defs>
)

/** Origin: the pin's head. */
export const Pin = () => (
  <>
    <path d="M0 0L2.2 3" stroke="#7d8c87" strokeWidth=".4" strokeLinecap="round" />
    <circle r=".95" fill="#e5386d" />
    <circle cx="-.28" cy="-.28" r=".28" fill="#ffc9d6" />
  </>
)

/** Origin: the pivot screw. Points along +x. The .blade groups open and close. */
export const Scissors = forwardRef<SVGGElement>((_, ref) => (
  <g ref={ref} visibility="hidden">
    {[1, -1].map(s => (
      <g key={s} className="blade" data-s={s}>
        <g transform={`scale(1 ${s})`}>
          <path d="M11 0L-5 -1.6L-6 .8L0 .9Z" fill={s > 0 ? '#eef3f1' : '#b9c6c1'} stroke="#17231f" strokeWidth=".25" />
          <ellipse
            cx="-9.4"
            cy="-2.6"
            rx="4.4"
            ry="2.5"
            transform="rotate(14 -9.4 -2.6)"
            fill="none"
            stroke="#e5386d"
            strokeWidth="1.6"
          />
        </g>
      </g>
    ))}
    <circle r=".6" fill="#17231f" />
  </g>
))

export const Logo = () => <span className="logo">Offcut</span>

/** The rest of the roll of cloth, standing at the right-hand edge. h = cloth width. */
export const Bolt = ({ h, u }: { h: number; u: number }) => (
  <g>
    <rect x={1.2 * u} y={-1.5 * u + 1.5 * u} width={7 * u} height={h} fill="#062d25" />
    <rect y={-1.5 * u} width={7 * u} height={h + 3 * u} rx={u} fill="#8a6442" />
    <rect width={7 * u} height={h} fill="url(#dot)" />
    <path d={`M${1.4 * u} 0V${h}M${5.4 * u} 0V${h}`} stroke="#26327f" strokeWidth={0.35 * u} opacity=".6" />
  </g>
)

// Garment icons on a 60 x 60 square. Replace each drawing with your own.
const top = (l: number, waist: number, hem: number, sl: number, cuff = 6, nd = 8) =>
  `M22 8Q30 ${8 + nd * 1.4} 38 8L45 11L${45 + sl * 0.42} ${11 + sl * 0.9}L${45 + sl * 0.42 - cuff} ${14 + sl * 0.9}L43 22L${30 + waist} 30L${30 + hem} ${l}L${30 - hem} ${l}L${30 - waist} 30L17 22L${15 - sl * 0.42 + cuff} ${14 + sl * 0.9}L${15 - sl * 0.42} ${11 + sl * 0.9}L15 11Z`
const legs = (w: number, hem: number, l = 54, flare = 0) =>
  `M${30 - w} 7H${30 + w}L${30 + w + 2 + flare} ${l}H${32 + flare + (w - hem)}L30 25L${28 - flare - (w - hem)} ${l}H${28 - w - flare}Z`
const ICONS: Record<string, [string, string?]> = {
  blouse: [top(32, 12, 12, 12, 7, 9), 'M30 18V32M23 32l2-7M37 32l-2-7'],
  kurti: [top(56, 11, 17, 22), 'M30 17v9M17 56l2-13M43 56l-2-13'],
  tee: [top(42, 14, 14, 17, 9, 5), 'M19 39H41'],
  wshirt: [top(45, 11, 14, 30), 'M30 15V45M24 8l5 8M36 8l-5 8M33 21v0M33 28v0M33 35v0'],
  wpants: [legs(10, 6), 'M20 11H40'],
  salwar: ['M19 7H41L52 40L43 54H35L30 27L25 54H17L8 40Z', 'M19 13H41M35 50H44M16 50H25'],
  shirt: [top(48, 14, 14, 31, 7), 'M30 15V48M24 8l5 8M36 8l-5 8M34 24h7v7h-7z'],
  trousers: [legs(12, 7), 'M18 11H42M30 11V20M22 16V52M38 16V52'],
  kurta: [top(56, 14, 16, 31, 7, 4), 'M30 13V28M27 13V28M14 56v-10M46 56v-10'],
  pyjama: [legs(13, 11), 'M17 11H43M30 11l-3 8M30 11l3 8'],
  frock: [
    'M23 8Q30 17 37 8L42 11Q51 13 50 20L42 21L40 27L52 52H8L20 27L18 21L10 20Q9 13 18 11Z',
    'M20 27H40M26 29l-5 22M34 29l5 22M30 29V51',
  ],
  jhabla: ['M24 14Q30 23 36 14L49 20L45 29L40 27L45 48H15L20 27L15 29L11 20Z', 'M18 43H42M30 30v0M26 33v0M34 33v0'],
  tote: ['M10 22H50L47 54H13Z', 'M20 22V14Q20 6 30 6Q40 6 40 14V22M24 33H36V43H24Z'],
  pouch: ['M8 17H52V47H8Z', 'M8 23H52M46 23v6'],
}
/** A scanned garment is drawn from its own first piece. */
const own = (id: string) => {
  const g = garment(id),
    p = centre(pathToPoly(g.draft(sizeOf(g, g.start))[0].d)),
    b = bounds(p),
    k = 46 / Math.max(b.x1 - b.x0, b.y1 - b.y0)
  return toPath(p.map(([x, y]) => [x * k + 30, y * k + 30]))
}
export const GarmentIcon = ({ id }: { id: string }) => (ICONS[id] ? draw(ICONS[id]) : draw([own(id)]))
const draw = (d: [string, string?]) => (
  <svg className="icon" width="60" height="60" viewBox="0 0 60 60" aria-hidden="true">
    <path d={d[0]} fill="#fff0e6" stroke="#17231f" strokeWidth="1.6" strokeLinejoin="round" strokeDasharray="4 2" />
    <path d={d[1]} fill="none" stroke="#e5386d" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
)

// ---------- Landing page scene. Each is a stand-alone drawing seen from above. ----------
export const BigScissors = () => (
  <svg viewBox="0 0 420 200" aria-hidden="true">
    <g transform="translate(10 14)" fill="#062d25">
      <path d="M0 60L230 84L236 104L228 108Z" />
      <path d="M0 128L228 74L238 88L232 104Z" />
    </g>
    <path d="M0 52L228 74L240 96L226 104Z" fill="#dfe6e3" />
    <path d="M0 52L228 74L232 84Z" fill="#fff" />
    <path d="M0 122L226 66L240 82L230 100Z" fill="#b9c6c1" />
    <path d="M0 122L226 66L232 74Z" fill="#eef3f1" />
    <g fill="none" strokeWidth="26">
      <g stroke="#a81c4a" transform="translate(5 7)">
        <ellipse cx="322" cy="142" rx="68" ry="38" transform="rotate(18 322 142)" />
        <ellipse cx="322" cy="38" rx="62" ry="33" transform="rotate(-17 322 38)" />
      </g>
      <g stroke="#e5386d">
        <ellipse cx="322" cy="142" rx="68" ry="38" transform="rotate(18 322 142)" />
        <ellipse cx="322" cy="38" rx="62" ry="33" transform="rotate(-17 322 38)" />
      </g>
    </g>
    <path
      d="M268 20Q300 -2 350 10M262 118Q300 104 350 122"
      fill="none"
      stroke="#ff8fb1"
      strokeWidth="6"
      strokeLinecap="round"
    />
    <circle cx="196" cy="86" r="11" fill="#17231f" />
    <circle cx="193" cy="83" r="4" fill="#8d9a95" />
  </svg>
)
export const Spool = ({ colour, dark }: { colour: string; dark: string }) => (
  <svg viewBox="0 0 120 150" aria-hidden="true">
    <rect x="16" y="18" width="92" height="122" rx="10" fill="#062d25" />
    <rect x="8" y="8" width="92" height="20" rx="6" fill="#d9a86f" />
    <rect x="8" y="112" width="92" height="20" rx="6" fill="#b98d62" />
    <rect x="16" y="28" width="76" height="84" fill={colour} />
    {[36, 46, 56, 66, 76, 86, 96, 106].map(y => (
      <path key={y} d={`M16 ${y}L92 ${y - 6}`} stroke={dark} strokeWidth="2.5" />
    ))}
    <rect x="22" y="28" width="10" height="84" fill="#fff" opacity=".28" />
    <ellipse cx="54" cy="14" rx="16" ry="4" fill="#8a6442" />
  </svg>
)
export const PinCushion = () => (
  <svg viewBox="0 0 190 180" aria-hidden="true">
    <ellipse cx="104" cy="104" rx="76" ry="68" fill="#062d25" />
    <ellipse cx="94" cy="92" rx="76" ry="68" fill="#d8322f" />
    <g fill="none" stroke="#a3201f" strokeWidth="5">
      <path d="M94 26Q60 92 94 158M94 26Q128 92 94 158M20 80Q90 120 168 82" />
    </g>
    <path d="M40 56Q60 34 88 32" fill="none" stroke="#ff8a80" strokeWidth="8" strokeLinecap="round" />
    <path d="M94 40L72 26L88 24L92 6L102 24L120 22L104 36L112 52Z" fill="#2e7d4f" />
    {[
      [50, 78, 24, 44, '#ffd02e'],
      [128, 66, 156, 34, '#fff6f2'],
      [70, 122, 44, 152, '#8f9be6'],
      [138, 112, 170, 136, '#ffc9d6'],
      [104, 88, 118, 52, '#ffd02e'],
    ].map(([x, y, u, v, c]) => (
      <g key={`${x}`}>
        <path d={`M${x} ${y}L${u} ${v}`} stroke="#eef3f1" strokeWidth="3" />
        <circle cx={u} cy={v} r="8" fill={c as string} />
        <circle cx={+u - 2} cy={+v - 2} r="2.5" fill="#fff" opacity=".8" />
      </g>
    ))}
  </svg>
)
export const TapeRoll = () => (
  <svg viewBox="0 0 520 210" aria-hidden="true">
    <path d="M112 178Q320 150 520 192V204Q320 164 112 190Z" fill="#062d25" />
    <path d="M96 128Q300 104 520 150V186Q300 142 96 166Z" fill="#ffd02e" />
    {Array.from({ length: 19 }, (_, i) => {
      const t = (i + 1) / 20,
        y = (1 - t) ** 2 * 128 + 2 * (1 - t) * t * 104 + t * t * 150,
        x = (1 - t) ** 2 * 96 + 2 * (1 - t) * t * 300 + t * t * 520
      return <path key={i} d={`M${x} ${y}v${i % 4 ? 11 : 19}`} stroke="#17231f" strokeWidth="2.6" />
    })}
    <circle cx="98" cy="102" r="82" fill="#062d25" />
    <circle cx="90" cy="90" r="82" fill="#ffd02e" />
    {[70, 57, 44, 31].map(r => (
      <circle key={r} cx="90" cy="90" r={r} fill="none" stroke="#c99a12" strokeWidth="3" />
    ))}
    <circle cx="90" cy="90" r="18" fill="#0d5a48" />
    <path d="M28 66Q44 26 86 18" fill="none" stroke="#fff3b8" strokeWidth="6" strokeLinecap="round" />
  </svg>
)
export const Buttons = () => (
  <svg viewBox="0 0 220 120" aria-hidden="true">
    {[
      [40, 44, 30, '#8f9be6', '#5563c1'],
      [112, 70, 38, '#fff6f2', '#d8c3b8'],
      [182, 38, 24, '#e5386d', '#a81c4a'],
    ].map(([x, y, r, c, d]) => (
      <g key={`${x}`}>
        <circle cx={+x + 5} cy={+y + 7} r={r} fill="#062d25" />
        <circle cx={x} cy={y} r={r} fill={c as string} />
        <circle cx={x} cy={y} r={+r * 0.72} fill="none" stroke={d as string} strokeWidth="4" />
        {[
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ].map(([a, b]) => (
          <circle key={`${a}${b}`} cx={+x + a * +r * 0.22} cy={+y + b * +r * 0.22} r={+r * 0.11} fill="#17231f" />
        ))}
      </g>
    ))}
  </svg>
)
export const Chalk = () => (
  <svg viewBox="0 0 130 110" aria-hidden="true">
    <path d="M20 96L66 18L124 88Z" fill="#062d25" />
    <path d="M10 86Q8 80 12 74L52 12Q58 4 66 12L112 70Q118 80 108 82Z" fill="#ffc9d6" />
    <path d="M10 86L108 82L104 90Q60 98 14 94Z" fill="#e79bb0" />
    <path d="M56 22L30 64" stroke="#fff" strokeWidth="7" strokeLinecap="round" opacity=".7" />
  </svg>
)
export const Speaker = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
    <path d="M3 9h4l6-5v16l-6-5H3z" fill="currentColor" />
    <path
      d={on ? 'M16 8.5q3.5 3.5 0 7M18.5 5.5q6.5 6.5 0 13' : 'M16.5 9l5.5 6M22 9l-5.5 6'}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
  </svg>
)

// ---------- The three ways in on the home screen. Each fills 200 x 130. ----------
const SCRAP = 'M34 26L78 16L112 26L166 14L172 56L186 84L160 116L112 104L70 118L24 104L34 66Z',
  // The same shape at a quarter of the size, so the printed cloth can be drawn four times larger.
  SMALL = SCRAP.replace(/\d+/g, n => String(+n / 4))
export const LeftoverArt = () => (
  <svg className="way" viewBox="0 0 200 130" aria-hidden="true">
    <path d={SCRAP} fill="#062d25" transform="translate(5 6)" />
    <g transform="scale(4)">
      <path d={SMALL} fill="url(#print)" />
    </g>
    <path d={SCRAP} fill="none" stroke="#ffc9d6" strokeWidth="4" strokeDasharray="11 6" strokeLinecap="round" />
    <g transform="translate(74 34)">
      <path d="M0 0H52V56H0Z" fill="#fff0e6" stroke="#17231f" strokeWidth="2.5" strokeDasharray="7 4" />
      <path d="M8 8H44V48H8Z" fill="none" stroke="#c9a693" strokeWidth="1.5" />
    </g>
    <g transform="translate(100 44) scale(5)">
      <Pin />
    </g>
  </svg>
)
export const OrderArt = () => (
  <svg className="way" viewBox="0 0 200 130" aria-hidden="true">
    <path d="M22 18H112V122H22Z" fill="#062d25" transform="translate(5 5)" />
    <path d="M22 14H112V118H22Z" fill="#ffd02e" />
    <g transform="translate(33 20) scale(1.13)">
      <GarmentIcon id="kurti" />
    </g>
    <path d="M34 98H100M34 108H80" stroke="#17231f" strokeWidth="3" strokeDasharray="6 4" />
    <g transform="translate(128 24)">
      <path d="M0 14Q30 26 60 14" fill="none" stroke="#e8d9b8" strokeWidth="3" />
      <g transform="scale(4)">
        <path d="M1 5L7 4L14 5L13 15L15 22L8 20L2 22L3 13Z" fill="url(#stripe)" stroke="#17231f" strokeWidth=".4" />
      </g>
      <path d="M12 8V26M46 8V26" stroke="#b98d62" strokeWidth="6" />
    </g>
  </svg>
)
export const RollArt = () => (
  <svg className="way" viewBox="0 0 200 130" aria-hidden="true">
    <path d="M14 34H150V106H14Z" fill="#062d25" transform="translate(5 6)" />
    <g transform="scale(4)">
      <path d="M3.5 8.5H37.5V26.5H3.5Z" fill="url(#dot)" />
    </g>
    <rect x="150" y="22" width="32" height="96" rx="6" fill="#8a6442" />
    <g transform="scale(4)">
      <path d="M37.5 8.5H45.5V26.5H37.5Z" fill="url(#dot)" />
    </g>
    <path d="M156 34V106M174 34V106" stroke="#26327f" strokeWidth="2.5" opacity=".6" />
    <path d="M14 112H150V126H14Z" fill="#ffd02e" />
    {Array.from({ length: 13 }, (_, i) => (
      <path key={i} d={`M${24 + i * 10} 112v${i % 5 === 4 ? 9 : 5}`} stroke="#17231f" strokeWidth="1.6" />
    ))}
  </svg>
)
export const Tick = () => (
  <svg className="mark" viewBox="0 0 20 20" aria-hidden="true">
    <circle cx="10" cy="10" r="9" fill="#0d5a48" />
    <path d="M5.5 10.5L9 14L15 6.5" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
  </svg>
)
export const Cross = () => (
  <svg className="mark" viewBox="0 0 20 20" aria-hidden="true">
    <circle cx="10" cy="10" r="9" fill="#a30f3c" />
    <path d="M6.5 6.5L13.5 13.5M13.5 6.5L6.5 13.5" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
  </svg>
)
export const Nearly = () => (
  <svg className="mark" viewBox="0 0 20 20" aria-hidden="true">
    <circle cx="10" cy="10" r="8" fill="#ffd02e" stroke="#17231f" strokeWidth="2" />
    <path d="M6 10H14" stroke="#17231f" strokeWidth="2.6" strokeLinecap="round" />
  </svg>
)
