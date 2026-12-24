// Garment drafts. Measurements are in inches, as tailors take them; finished
// outlines are converted to centimetres. These are simplified starting drafts:
// have a tailor test-stitch each one before it is used on a customer's cloth.
import { Pt, area, bounds, grow, pathToPoly } from './geometry'

export type Measures = Record<string, number>
export type Part = {
  key: string
  name: string
  qty: number
  mirror: boolean
  anyWay: boolean
  poly: Pt[]
  stitch: Pt[]
  darts: Pt[][]
  area: number
}
type RawPart = {
  key: string
  name: string
  d: string
  qty?: number
  mirror?: boolean
  anyWay?: boolean
  seam?: number
  darts?: [Pt, Pt, Pt][]
}
export type Group = 'Women' | 'Men' | 'Kids' | 'Bags' | 'Mine'
export type Garment = {
  id: string
  group: Group
  name: string
  note?: string
  fields: [key: string, label: string, min: number, max: number][]
  sizes: Record<string, number[]>
  start: string
  draft: (m: Measures) => RawPart[]
}

const INCH = 2.54
export const SEAM = 0.5

// ---------- shared shapes ----------
/** q: quarter chest, sh: half shoulder, nw/nd: half neck width and depth, ad: armhole depth, drop: shoulder slope. */
type Body = {
  q: number
  sh: number
  nw: number
  nd: number
  ad: number
  drop?: number
  wq?: number
  wy?: number
  hq: number
  L: number
}
const sideSeam = (b: Body, s: 1 | -1) => (b.wq && b.wy ? (s > 0 ? `L${b.wq} ${b.wy}` : `L${-b.wq} ${b.wy}`) : '')
/** Whole front or back, opened out. */
const body = (b: Body, d = b.drop ?? 1.4) =>
  `M${-b.nw} 0Q0 ${b.nd * 2} ${b.nw} 0L${b.sh} ${d}Q${b.sh - 0.5} ${b.ad} ${b.q} ${b.ad}${sideSeam(b, 1)}L${b.hq} ${b.L}L${-b.hq} ${b.L}${sideSeam(b, -1)}L${-b.q} ${b.ad}Q${0.5 - b.sh} ${b.ad} ${-b.sh} ${d}Z`
/** One side of a front or back that opens, with an overlap of `lap` for buttons, hooks or snaps. */
const halfFront = (b: Body, lap: number, d = b.drop ?? 1.4) =>
  `M${-lap} ${b.nd}L0 ${b.nd}Q${b.nw} ${b.nd} ${b.nw} 0L${b.sh} ${d}Q${b.sh - 0.5} ${b.ad} ${b.q} ${b.ad}${sideSeam(b, 1)}L${b.hq} ${b.L}L${-lap} ${b.L}Z`

// ---------- seams that have to match ----------
/** Length along an open path. */
export const along = (d: string) =>
  pathToPoly(d).reduce((t, p, i, a) => (i ? t + Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) : 0), 0)
const armhole = (b: Body, drop = b.drop ?? 1.4) => along(`M${b.sh} ${drop}Q${b.sh - 0.5} ${b.ad} ${b.q} ${b.ad}`)
/** Neckline of a whole front or back, and of one side that opens at the centre. */
const neckWhole = (b: Body) => along(`M${-b.nw} 0Q0 ${b.nd * 2} ${b.nw} 0`),
  neckHalf = (b: Body) => along(`M0 ${b.nd}Q${b.nw} ${b.nd} ${b.nw} 0`)
/** Finds x between lo and hi where a rising measurement reaches its target. */
const solve = (target: number, lo: number, hi: number, f: (x: number) => number) => {
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2
    if (f(m) < target) lo = m
    else hi = m
  }
  return (lo + hi) / 2
}
const capLine = (half: number, cap: number) => `M${-half} ${cap}Q${-half * 0.5} 0 0 0Q${half * 0.5} 0 ${half} ${cap}`
/**
 * A sleeve whose curved top is exactly as long as the armhole it is sewn into, plus `ease` for shaping.
 * hole: front and back armholes together. cap: height of the curve.
 */
const sleeve = (hole: number, cap: number, L: number, wrist: number, ease = 0.03) => {
  const half = solve(hole * (1 + ease), 1.5, 16, h => along(capLine(h, cap))),
    w = Math.min(wrist, half)
  return `${capLine(half, cap)}L${w} ${L}L${-w} ${L}Z`
}

/** Back that hangs from a yoke. */
const yokedBack = (b: Body, y: number) =>
  `M${-b.sh} 0L${b.sh} 0Q${b.sh - 0.4} ${b.ad - y} ${b.q} ${b.ad - y}${b.wq && b.wy ? `L${b.wq} ${b.wy - y}` : ''}L${b.hq} ${b.L - y}L${-b.hq} ${b.L - y}${b.wq && b.wy ? `L${-b.wq} ${b.wy - y}` : ''}L${-b.q} ${b.ad - y}Q${0.4 - b.sh} ${b.ad - y} ${-b.sh} 0Z`
const yoke = (sh: number, nw: number, y: number) =>
  `M${-nw} 0Q0 2.4 ${nw} 0L${sh} 1.4L${sh} ${y + 0.6}L${-sh} ${y + 0.6}L${-sh} 1.4Z`
const box = (w: number, h: number) => `M0 0L${w} 0L${w} ${h}L0 ${h}Z`
const taper = (top: number, bottom: number, h: number) =>
  `M${-top / 2} 0L${top / 2} 0L${bottom / 2} ${h}L${-bottom / 2} ${h}Z`
const collar = (w: number) => `M.6 0L${w - 0.6} 0L${w} 3Q${w / 2} 2.4 0 3Z`

/** One front or back trouser panel: side seam on the left, seat curve on the right. */
const legPanel = (waist: number, hip: number, fork: number, rise: number, L: number, hem: number, raise: number) => {
  const mid = (hip + fork) / 2,
    off = Math.max(0.3, (hip - waist) * 0.45)
  return `M${off} 0L${off + waist} ${-raise}L${hip} ${rise * 0.6}Q${hip} ${rise} ${hip + fork} ${rise}L${mid + hem / 2} ${L}L${mid - hem / 2} ${L}L0 ${rise}Q0 ${rise * 0.4} ${off} 0Z`
}
/** Loose pyjama leg, front and back cut as one. */
const looseLeg = (hip: number, L: number, hem: number) => {
  const a = (hip + 8) / 4,
    r = hip / 4 + 4
  return `M${-a} 0L${a} 0L${a} ${r * 0.5}Q${a} ${r} ${a + hip / 20} ${r}L${hem / 2} ${L}L${-hem / 2} ${L}L${-a - hip / 14} ${r}Q${-a} ${r} ${-a} ${r * 0.5}Z`
}
const dart = (x: number, y: number, h: number, w = 0.5): [Pt, Pt, Pt] => [
  [x - w, y],
  [x, y - h],
  [x + w, y],
]

const shirt = (m: Measures, chest: number, ease: number, neck: number, shaped: boolean): RawPart[] => {
  const q = (chest + ease) / 4,
    sh = m.shoulder / 2,
    ad = chest / 6 + 3,
    nw = neck / 6,
    y = 3.2,
    lap = 1.25
  const base: Body = {
    q,
    sh,
    nw,
    nd: 2,
    ad,
    hq: shaped ? (m.hip + 3) / 4 : q,
    L: m.length + 1,
    ...(shaped ? { wq: (m.waist + 5) / 4, wy: m.length * 0.6 } : {}),
  }
  // Lower the front neck until the whole neckline suits the neck, then cut the collar to that length.
  const backNeck = along(`M${-nw} 0Q0 2.4 ${nw} 0`),
    b = { ...base, nd: solve(neck + 0.5 - backNeck, 0.8, 6, nd => 2 * neckHalf({ ...base, nd })) },
    neckline = backNeck + 2 * neckHalf(b)
  const backHole = along(`M${sh} 0Q${sh - 0.4} ${ad - y} ${q} ${ad - y}`) + y + 0.6 - 1.4,
    wrist = chest / 8 + 0.3
  return [
    {
      key: 'front',
      name: 'Front',
      d: halfFront(b, lap),
      qty: 2,
      mirror: true,
      darts: shaped ? [dart(q * 0.5, m.length * 0.6 + 3, 6, 0.3)] : [],
    },
    { key: 'back', name: 'Back', d: yokedBack(b, y) },
    {
      key: 'sleeve',
      name: 'Sleeve',
      d: sleeve(armhole(b) + backHole, 4.6, m.sleeve - 2, wrist, 0.02),
      qty: 2,
      mirror: true,
    },
    { key: 'yoke', name: 'Yoke', d: yoke(sh, nw, y), qty: 2, anyWay: true },
    { key: 'collar', name: 'Collar', d: collar(neckline), qty: 2, anyWay: true },
    { key: 'stand', name: 'Collar stand', d: box(neckline + lap * 2, 1.4), qty: 2, anyWay: true },
    { key: 'cuff', name: 'Cuff', d: box(wrist * 2 - 0.8, 2.6), qty: 4, anyWay: true },
  ]
}
const trousers = (m: Measures, ease: number): RawPart[] => {
  const h = (m.hip + ease) / 4,
    w = m.waist / 4,
    rise = m.hip / 4 + 1.2,
    L = m.length + 1.5
  return [
    {
      key: 'front',
      name: 'Front',
      d: legPanel(w + 0.5, h - 0.3, m.hip / 18, rise, L, m.bottom / 2 - 0.5, 0),
      qty: 2,
      mirror: true,
    },
    {
      key: 'back',
      name: 'Back',
      d: legPanel(w + 1.2, h + 0.5, m.hip / 9, rise, L, m.bottom / 2 + 0.5, 1.2),
      qty: 2,
      mirror: true,
      darts: [
        [
          [w * 0.55 + 0.6, -0.5],
          [w * 0.55 + 0.9, 3.6],
          [w * 0.55 + 1.4, -0.6],
        ],
      ],
    },
    { key: 'band', name: 'Waistband', d: box(m.waist / 2 + 1.25, 3), qty: 2, anyWay: true },
  ]
}

const F = {
  bust: ['bust', 'Bust', 26, 56],
  chest: ['chest', 'Chest', 28, 58],
  waist: ['waist', 'Waist', 22, 54],
  hip: ['hip', 'Hip', 28, 60],
  shoulder: ['shoulder', 'Shoulder', 11, 23],
  neck: ['neck', 'Neck', 12, 21],
} satisfies Record<string, [string, string, number, number]>
const len = (a: number, b: number): [string, string, number, number] => ['length', 'Length', a, b]
const slv = (a: number, b: number): [string, string, number, number] => ['sleeve', 'Sleeve', a, b]
const bot = (a: number, b: number): [string, string, number, number] => ['bottom', 'Bottom', a, b]

// ---------- the garments. Size rows follow the order of `fields`. ----------
export const GARMENTS: Garment[] = [
  {
    id: 'blouse',
    group: 'Women',
    name: 'Saree blouse',
    fields: [F.bust, F.waist, F.shoulder, len(11, 22), slv(2, 20)],
    start: 'M',
    sizes: {
      S: [32, 26, 13.5, 14, 6],
      M: [36, 30, 14, 14.5, 6.5],
      L: [40, 34, 14.5, 15, 7],
      XL: [44, 38, 15, 15.5, 7.5],
    },
    draft: m => {
      const q = (m.bust + 2) / 4,
        b: Body = {
          q,
          sh: m.shoulder / 2,
          nw: 3,
          nd: 6.5,
          ad: m.bust / 8 + 3.6,
          hq: (m.waist + 2) / 4 + 1,
          L: m.length + 1,
        }
      return [
        {
          key: 'front',
          name: 'Front',
          d: halfFront(b, 1),
          qty: 2,
          mirror: true,
          darts: [dart(q * 0.45, m.length + 1, 4.5, 0.6)],
        },
        {
          key: 'back',
          name: 'Back',
          d: body({ ...b, nd: 5 }),
          darts: [dart(-q * 0.5, m.length + 1, 4), dart(q * 0.5, m.length + 1, 4)],
        },
        {
          key: 'sleeve',
          name: 'Sleeve',
          d: sleeve(armhole(b) * 2, 3.6, m.sleeve + 1, m.bust / 6),
          qty: 2,
          mirror: true,
        },
      ]
    },
  },
  {
    id: 'kurti',
    group: 'Women',
    name: 'Kurti',
    fields: [F.bust, F.waist, F.hip, F.shoulder, len(24, 56), slv(3, 24)],
    start: 'M',
    sizes: {
      S: [32, 27, 36, 13.5, 42, 16],
      M: [36, 31, 39, 14, 43, 17],
      L: [40, 35, 43, 14.5, 44, 17.5],
      XL: [44, 39, 47, 15, 44, 18],
    },
    draft: m => {
      const b: Body = {
        q: (m.bust + 3) / 4,
        sh: m.shoulder / 2,
        nw: 3.2,
        nd: 6,
        ad: m.bust / 8 + 4.2,
        wq: (m.waist + 4) / 4,
        wy: 15,
        hq: (m.hip + 5) / 4 + m.length / 40,
        L: m.length + 1,
      }
      return [
        { key: 'front', name: 'Front', d: body(b) },
        { key: 'back', name: 'Back', d: body({ ...b, nd: 3 }) },
        {
          key: 'sleeve',
          name: 'Sleeve',
          d: sleeve(armhole(b) * 2, 4, m.sleeve + 1, m.bust / 8 + 0.5),
          qty: 2,
          mirror: true,
        },
      ]
    },
  },
  {
    id: 'tee',
    group: 'Women',
    name: 'Relaxed T-shirt',
    note: 'For stretch knit cloth',
    fields: [F.bust, F.shoulder, len(20, 34), slv(5, 24)],
    start: 'M',
    sizes: { S: [32, 14, 25, 8], M: [36, 14.5, 26, 8.5], L: [40, 15, 27, 9], XL: [44, 15.5, 28, 9.5] },
    draft: m => {
      const q = (m.bust + 8) / 4,
        b: Body = {
          q,
          sh: Math.min(q - 0.4, m.shoulder / 2 + 1.8),
          nw: 3.6,
          nd: 3.6,
          ad: m.bust / 8 + 5,
          hq: q,
          L: m.length + 1,
        },
        back = { ...b, nd: 1.2 }
      return [
        { key: 'front', name: 'Front', d: body(b) },
        { key: 'back', name: 'Back', d: body(back) },
        {
          key: 'sleeve',
          name: 'Sleeve',
          d: sleeve(armhole(b) * 2, 2.6, m.sleeve + 1, m.bust / 5 - 0.2, 0.01),
          qty: 2,
          mirror: true,
        },
        { key: 'rib', name: 'Neckband', d: box((neckWhole(b) + neckWhole(back)) * 0.88, 2), anyWay: true },
      ]
    },
  },
  {
    id: 'wshirt',
    group: 'Women',
    name: 'Shirt',
    fields: [F.bust, F.waist, F.hip, F.shoulder, len(22, 36), slv(6, 26)],
    start: 'M',
    sizes: {
      S: [32, 27, 36, 14, 25, 22],
      M: [36, 31, 39, 14.5, 26, 22.5],
      L: [40, 35, 43, 15, 27, 23],
      XL: [44, 39, 47, 15.5, 28, 23],
    },
    draft: m => shirt(m, m.bust, 4, m.bust * 0.39, true),
  },
  {
    id: 'wpants',
    group: 'Women',
    name: 'Pants',
    fields: [F.waist, F.hip, len(24, 44), bot(9, 30)],
    start: 'M',
    sizes: { S: [27, 36, 36, 12], M: [31, 39, 37, 13], L: [35, 43, 38, 14], XL: [39, 47, 38, 15] },
    draft: m => trousers(m, 2),
  },
  {
    id: 'salwar',
    group: 'Women',
    name: 'Salwar',
    fields: [F.hip, len(30, 46), bot(9, 20)],
    start: 'M',
    sizes: { S: [36, 37, 12], M: [39, 38, 13], L: [43, 39, 14], XL: [47, 40, 14] },
    draft: m => {
      const L = m.length - 6
      return [
        { key: 'leg', name: 'Leg panel', d: box(m.bottom + 1, L), qty: 2 },
        { key: 'kali', name: 'Side panel', d: `M0 0L${m.hip / 4.2} 0L1.5 ${L}L0 ${L}Z`, qty: 4, mirror: true },
        { key: 'belt', name: 'Belt', d: box((m.hip + 10) / 2, 8), qty: 2 },
      ]
    },
  },

  {
    id: 'shirt',
    group: 'Men',
    name: 'Shirt',
    fields: [F.chest, F.shoulder, F.neck, len(24, 36), slv(8, 28)],
    start: 'M',
    sizes: {
      S: [36, 17, 15, 28, 23.5],
      M: [38, 17.5, 15.5, 29, 24],
      L: [41, 18, 16, 30, 24.5],
      XL: [44, 19, 17, 31, 25],
    },
    draft: m => shirt(m, m.chest, 5, m.neck, false),
  },
  {
    id: 'trousers',
    group: 'Men',
    name: 'Trousers',
    fields: [F.waist, F.hip, len(28, 48), bot(12, 26)],
    start: 'M',
    sizes: { S: [30, 36, 39, 15], M: [32, 38, 40, 15.5], L: [36, 41, 41, 16], XL: [40, 45, 42, 17] },
    draft: m => trousers(m, 3),
  },
  {
    id: 'kurta',
    group: 'Men',
    name: 'Kurta',
    fields: [F.chest, F.shoulder, F.neck, len(28, 50), slv(16, 28)],
    start: 'M',
    sizes: {
      S: [36, 17, 15, 38, 24],
      M: [38, 17.5, 15.5, 40, 24.5],
      L: [41, 18, 16, 42, 25],
      XL: [44, 19, 17, 43, 25.5],
    },
    draft: m => {
      const s = m.shoulder / 2 + 0.5,
        ad = m.chest / 6 + 3.4,
        top = Math.max(1.5, (m.chest + 7) / 4 - s),
        L = m.length + 1,
        nw = m.neck / 6
      const panel = (nd: number) => `M${-nw} 0Q0 ${nd * 2} ${nw} 0L${s} 1.2L${s} ${L}L${-s} ${L}L${-s} 1.2Z`
      const front = solve(m.neck + 0.5 - along(`M${-nw} 0Q0 2 ${nw} 0`), 1, 8, nd =>
          along(`M${-nw} 0Q0 ${nd * 2} ${nw} 0`),
        ),
        neckline = along(`M${-nw} 0Q0 2 ${nw} 0`) + along(`M${-nw} 0Q0 ${front * 2} ${nw} 0`)
      // The dashed line down the front is the opening that lets it go over the head.
      return [
        {
          key: 'front',
          name: 'Front',
          d: panel(front),
          darts: [
            [
              [0, front],
              [0, front + 10],
              [0, front + 10],
            ],
          ],
        },
        { key: 'back', name: 'Back', d: panel(1) },
        { key: 'sleeve', name: 'Sleeve', d: taper(ad * 2, m.chest / 4 + 2, m.sleeve + 1), qty: 2 },
        {
          key: 'kali',
          name: 'Side panel',
          d: `M0 0L${top} 0L${top + 4.5} ${L - ad}L0 ${L - ad}Z`,
          qty: 4,
          mirror: true,
        },
        { key: 'band', name: 'Collar band', d: box(neckline + 1, 1.6), qty: 2, anyWay: true },
      ]
    },
  },
  {
    id: 'pyjama',
    group: 'Men',
    name: 'Pyjama',
    fields: [F.hip, len(28, 48), bot(12, 28)],
    start: 'M',
    sizes: { S: [36, 38, 17], M: [38, 40, 18], L: [41, 41, 19], XL: [45, 42, 20] },
    draft: m => [{ key: 'leg', name: 'Leg', d: looseLeg(m.hip, m.length + 2.5, m.bottom), qty: 2, mirror: true }],
  },

  {
    id: 'frock',
    group: 'Kids',
    name: 'Frock',
    note: 'Opens at the back',
    fields: [
      ['chest', 'Chest', 17, 34],
      ['waist', 'Waist', 16, 32],
      ['shoulder', 'Shoulder', 7, 15],
      len(14, 40),
      slv(2, 14),
    ],
    start: '3-4 yr',
    sizes: {
      '1-2 yr': [20, 20, 8.5, 18, 3.5],
      '3-4 yr': [22, 21, 9.5, 21, 4],
      '5-6 yr': [24, 22, 10.5, 24, 4.5],
      '7-8 yr': [26, 23.5, 11, 27, 5],
    },
    draft: m => {
      const wl = m.chest / 4 + 3.2,
        b: Body = {
          q: (m.chest + 3) / 4,
          sh: m.shoulder / 2,
          nw: m.chest / 11,
          nd: 2.4,
          ad: m.chest / 8 + 2.9,
          drop: 0.9,
          hq: (m.waist + 3) / 4,
          L: wl,
        }
      return [
        { key: 'bfront', name: 'Bodice front', d: body(b) },
        { key: 'bback', name: 'Bodice back', d: halfFront({ ...b, nd: 1.2 }, 0.75), qty: 2, mirror: true },
        { key: 'skirt', name: 'Skirt', d: taper(m.waist * 0.85, m.waist * 1.15, m.length - wl + 1.5), qty: 2 },
        {
          key: 'sleeve',
          name: 'Sleeve',
          d: sleeve(armhole(b) * 2, 2.2, m.sleeve + 1, m.chest / 5 + 0.4, 0.12),
          qty: 2,
          mirror: true,
        },
      ]
    },
  },
  {
    id: 'jhabla',
    group: 'Kids',
    name: 'Jhabla',
    note: 'Baby top, opens at the back',
    fields: [['chest', 'Chest', 14, 24], ['shoulder', 'Shoulder', 6, 11], len(8, 18)],
    start: '3-6 mo',
    sizes: { '0-3 mo': [16, 7, 10], '3-6 mo': [17, 7.5, 11], '6-12 mo': [18.5, 8, 12.5] },
    draft: m => {
      const b: Body = {
        q: (m.chest + 3) / 4,
        sh: m.shoulder / 2,
        nw: 1.9,
        nd: 1.9,
        ad: m.chest / 8 + 2.4,
        drop: 0.8,
        hq: (m.chest + 6) / 4,
        L: m.length + 0.8,
      }
      return [
        { key: 'front', name: 'Front', d: body(b) },
        { key: 'back', name: 'Back', d: halfFront({ ...b, nd: 1 }, 0.75), qty: 2, mirror: true },
      ]
    },
  },

  {
    id: 'pouch',
    group: 'Bags',
    name: 'Zip pouch',
    fields: [
      ['width', 'Width', 4, 16],
      ['height', 'Height', 3, 12],
    ],
    start: 'M',
    sizes: { S: [5, 4], M: [7, 5.5], L: [10, 7.5] },
    draft: m => [{ key: 'side', name: 'Side', d: box(m.width, m.height), qty: 2, anyWay: true }],
  },
  {
    id: 'tote',
    group: 'Bags',
    name: 'Tote bag',
    fields: [
      ['width', 'Width', 8, 20],
      ['height', 'Height', 9, 20],
      ['depth', 'Depth', 1, 6],
      ['strap', 'Strap length', 12, 34],
    ],
    start: 'M',
    sizes: { Mini: [8, 9, 2, 14], S: [10, 11, 2, 20], M: [13, 14, 3, 23], L: [15, 16, 4, 25] },
    draft: m => {
      // The square notches fold into a flat base; the top has a 1.5 inch turned hem.
      const c = m.depth / 2,
        w = m.width + m.depth,
        h = m.height + c + 1.5
      const panel = `M0 0L${w} 0L${w} ${h - c}L${w - c} ${h - c}L${w - c} ${h}L${c} ${h}L${c} ${h - c}L0 ${h - c}Z`
      return [
        { key: 'panel', name: 'Panel', d: panel, qty: 2 },
        { key: 'strap', name: 'Strap', d: box(2.5, m.strap), qty: 2, anyWay: true },
        { key: 'pocket', name: 'Pocket', d: box(m.width * 0.5, m.width * 0.5 + 0.5), anyWay: true },
      ]
    },
  },
]
/** Patterns the tailor scanned. Filled in by library.ts. */
let mine: Garment[] = []
export const setMine = (g: Garment[]) => {
  mine = g
}
export const allGarments = () => [...GARMENTS, ...mine]
export const garment = (id: string) => allGarments().find(g => g.id === id)!
/** Lower-case name for the middle of a sentence, keeping the T in T-shirt. */
export const inWords = (g: Garment) => g.name.toLowerCase().replace('t-shirt', 'T-shirt')
export const sizeOf = (g: Garment, size: string): Measures =>
  Object.fromEntries(g.fields.map((f, i) => [f[0], g.sizes[size][i]]))

/** Drafts every part of a garment, adds the seam allowance, and centres each part on 0,0. */
export function draft(id: string, m: Measures): Part[] {
  return garment(id)
    .draft(m)
    .map(r => {
      const stitch = pathToPoly(r.d, INCH),
        extra = r.seam ?? SEAM,
        poly = extra ? grow(stitch, extra * INCH) : stitch,
        b = bounds(poly),
        cx = (b.x0 + b.x1) / 2,
        cy = (b.y0 + b.y1) / 2
      const c = (p: Pt[]): Pt[] => p.map(([x, y]) => [x - cx, y - cy])
      return {
        key: r.key,
        name: r.name,
        qty: r.qty ?? 1,
        mirror: !!r.mirror,
        anyWay: !!r.anyWay,
        poly: c(poly),
        stitch: c(stitch),
        darts: (r.darts ?? []).map(d => c(d.map(([x, y]) => [x * INCH, y * INCH]))),
        area: area(poly),
      }
    })
}
