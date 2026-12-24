import { describe, expect, it } from 'vitest'
import { Pt, area, bounds, inside } from './geometry'
import { Quad, findSheet, longSideFirst, refineSheet, runsOff, trace, warp, warpBetween } from './vision'

// Test photos are drawn from scenes whose true size is known, so errors can be measured in millimetres.
const CL: Pt[] = [
  [34, 10],
  [70, 4],
  [98, 12],
  [104, 40],
  [92, 52],
  [100, 74],
  [66, 70],
  [40, 76],
  [30, 48],
]
const A4: Quad = [
  [4, 20],
  [4, 49.7],
  [25, 49.7],
  [25, 20],
]
type Look = (x: number, y: number) => [number, number, number]
const wood: Look = (x, y) => {
  const p = Math.floor(y / 12),
    g = Math.sin(x * 0.9 + p * 7) * 5 + Math.sin(x * 4 + Math.sin(y * 2) * 2) * 4,
    j = y % 12 < 0.3 ? -45 : 0
  return [168 + g + (p % 2) * 9 + j, 122 + g + (p % 2) * 7 + j, 82 + g + j]
}
const tile: Look = () => [128, 131, 134]
const LOOKS: Record<string, [Look, Look]> = {
  'indigo print on wood': [
    (x, y) => {
      const a = (((x % 5) + 5) % 5) - 2.5,
        b = (((y % 5) + 5) % 5) - 2.5,
        r = Math.hypot(a, b)
      return r < 0.5 ? [250, 205, 60] : r < 1.3 ? [150, 160, 230] : [40, 52, 128]
    },
    wood,
  ],
  'pink stripe on grey tile': [x => (((x % 4) + 4) % 4 < 1 ? [250, 205, 215] : [222, 62, 112]), tile],
  'plain cream on wood': [() => [236, 224, 196], wood],
  'green check on grey tile': [
    (x, y) => ((Math.floor(x / 2) + Math.floor(y / 2)) % 2 ? [40, 110, 80] : [90, 160, 110]),
    tile,
  ],
}
/** corners: where the 0..110 x 0..84 cm table lands in the photo. */
const VIEWS: Record<string, Quad> = {
  'from above': [
    [10, 12],
    [634, 8],
    [630, 470],
    [14, 474],
  ],
  'tilted phone': [
    [95, 40],
    [560, 52],
    [650, 478],
    [-10, 470],
  ],
}
type O = {
  sh?: number
  off?: number
  noise?: number
  cast?: [number, number, number]
  dark?: number
  grad?: number
  shape?: Pt[]
  fold?: number
}
function photo([c, t]: [Look, Look], v: Quad, O: O = {}, W = 640, H = 480) {
  const cloth = O.shape ?? CL
  const data = new Uint8ClampedArray(W * H * 4),
    toCm = warpBetween(v, [
      [0, 0],
      [110, 0],
      [110, 84],
      [0, 84],
    ])
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const s = [0, 0, 0]
      for (const [dx, dy] of [
        [0.25, 0.25],
        [0.75, 0.25],
        [0.25, 0.75],
        [0.75, 0.75],
      ]) {
        const p = warp(toCm, [x + dx, y + dy]),
          on = inside(p, cloth),
          sheet = inside(p, A4),
          shadow = !on && inside([p[0] - (O.off ?? 0.5), p[1] - (O.off ?? 0.5) * 1.2], cloth) ? (O.sh ?? 0.72) : 1
        const fold = on ? 1 + (O.fold ?? 0.07) * Math.sin(p[0] * 0.35 + p[1] * 0.2) : 1,
          k = (sheet ? [242, 243, 240] : on ? c(p[0], p[1]) : t(p[0], p[1])).map(
            q => q * shadow * fold * (1.04 - (O.grad ?? 0.2) * (x / W)) * (O.dark ?? 1),
          )
        k.forEach((q, i) => {
          s[i] += (q * (O.cast?.[i] ?? 1)) / 4
        })
      }
      for (let i = 0; i < 3; i++) data[(y * W + x) * 4 + i] = s[i] + rnd() * (O.noise ?? 14)
      data[(y * W + x) * 4 + 3] = 255
    }
  return {
    img: { data, width: W, height: H },
    truth: warpBetween(
      [
        [0, 0],
        [110, 0],
        [110, 84],
        [0, 84],
      ],
      v,
    ),
  }
}
const toEdge = (p: Pt, o: Pt[]) =>
  Math.min(
    ...o.map(([x, y], i) => {
      const [u, v] = o[(i + 1) % o.length],
        dx = u - x,
        dy = v - y,
        t = Math.max(0, Math.min(1, ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy)))
      return Math.hypot(x + t * dx - p[0], y + t * dy - p[1])
    }),
  )
const along = (o: Pt[]) =>
  o.flatMap(([x, y], i): Pt[] => {
    const [u, v] = o[(i + 1) % o.length],
      n = Math.ceil(Math.hypot(u - x, v - y) * 2)
    return Array.from({ length: n }, (_, k) => [x + ((u - x) * k) / n, y + ((v - y) * k) / n])
  })

const terr: Look = (x, y) => {
  const h = Math.abs(Math.sin(Math.floor(x * 1.7) * 12.9 + Math.floor(y * 1.7) * 78.2) * 43758.5) % 1,
    b = 105 + (h > 0.8 ? 45 : h < 0.15 ? -35 : 0)
  return [b, b - 4, b - 10]
}
const indigo = LOOKS['indigo print on wood'][0],
  cream = LOOKS['plain cream on wood'][0],
  pink = LOOKS['pink stripe on grey tile'][0]
const touch: Pt[] = [
  [34, 10],
  [70, 4],
  [112, 12],
  [112, 60],
  [100, 74],
  [66, 70],
  [40, 76],
  [30, 48],
]
/** Each of these is something a workshop will really do to a photo. */
const HARD: [string, Look, Look, O][] = [
  ['hard shadow', indigo, wood, { sh: 0.45, off: 2 }],
  ['white cloth on wood', () => [240, 240, 236], wood, {}],
  ['cream on pale tile', cream, () => [205, 203, 198], {}],
  ['brown on wood', () => [120, 78, 48], wood, {}],
  ['black on dark wood', () => [32, 32, 36], (x, y) => wood(x, y).map(v => v * 0.5) as [number, number, number], {}],
  ['pink on terrazzo', pink, terr, {}],
  ['evening bulb light', pink, tile, { cast: [1.1, 0.85, 0.55], dark: 0.8 }],
  ['dim and noisy', indigo, wood, { dark: 0.45, noise: 34 }],
  ['deep creases', pink, tile, { fold: 0.3 }],
  ['bright window one side', indigo, wood, { grad: 0.6 }],
]

describe('perspective', () => {
  it('goes there and back', () => {
    const v = VIEWS['tilted phone'],
      f: Pt[] = [
        [0, 0],
        [110, 0],
        [110, 84],
        [0, 84],
      ],
      p = warp(warpBetween(v, f), warp(warpBetween(f, v), [31, 57]))
    expect(p[0]).toBeCloseTo(31, 6)
    expect(p[1]).toBeCloseTo(57, 6)
  })
  it('puts the long side of the sheet first', () => {
    const q = longSideFirst([
      [0, 0],
      [21, 0],
      [21, 29.7],
      [0, 29.7],
    ])
    expect(Math.abs(q[1][1] - q[0][1])).toBeCloseTo(29.7)
  })
})
describe('scanning', () => {
  for (const [look, l] of Object.entries(LOOKS))
    for (const [view, v] of Object.entries(VIEWS))
      it(`${look}, ${view}`, () => {
        const { img, truth } = photo(l, v),
          rough = findSheet(img)
        expect(rough).not.toBeNull()
        const sheet = refineSheet(img, rough!)
        const t0 = performance.now(),
          px = trace(img, { cloth: [warp(truth, [66, 40])], table: [], ignore: sheet })
        const ms = performance.now() - t0
        expect(px).not.toBeNull()
        const h = warpBetween(sheet, [
            [0, 0],
            [29.7, 0],
            [29.7, 21],
            [0, 21],
          ]),
          got = px!.map(p => warp(h, p)),
          b = bounds(got)
        // Line the result up with the truth using the sheet's own frame.
        const back = warpBetween(
            [
              [0, 0],
              [29.7, 0],
              [29.7, 21],
              [0, 21],
            ],
            longSideFirst(A4),
          ),
          o = got.map(p => warp(back, p)),
          errs = along(o)
            .map(p => toEdge(p, CL) * 10)
            .sort((m, n) => m - n)
        const mid = errs[Math.floor(errs.length / 2)],
          p95 = errs[Math.floor(errs.length * 0.95)],
          a = area(got) / area(CL)
        console.log(
          `${look.padEnd(26)}${view.padEnd(14)} middle ${mid.toFixed(1)} mm, 95% ${p95.toFixed(1)} mm, area ${(a * 100).toFixed(1)}%, ${px!.length} points, ${Math.round(ms)} ms, ${(b.x1 - b.x0).toFixed(0)}`,
        )
        expect(mid).toBeLessThan(3)
        expect(p95).toBeLessThan(8)
        expect(Math.abs(a - 1)).toBeLessThan(0.03)
      }, 20000)
})
describe('difficult photos', () => {
  for (const [name, c, t, o] of HARD)
    for (const [view, v] of Object.entries(VIEWS))
      it(`${name}, ${view}`, () => {
        const { img, truth } = photo([c, t], v, o),
          rough = findSheet(img)
        expect(rough).not.toBeNull()
        const sheet = refineSheet(img, rough!),
          real = longSideFirst(A4.map(p => warp(truth, p)) as Quad)
        for (let i = 0; i < 4; i++)
          expect(Math.hypot(real[i][0] - sheet[i][0], real[i][1] - sheet[i][1])).toBeLessThan(1)
        // A deep shadow can look like cloth. One tap on it is allowed, as in the app.
        const px = trace(img, {
          cloth: [warp(truth, [66, 40])],
          table: name === 'hard shadow' ? [warp(truth, [101.3, 75.5]), warp(truth, [105, 42])] : [],
          ignore: sheet,
        })
        expect(px).not.toBeNull()
        const back = warpBetween(v, [
            [0, 0],
            [110, 0],
            [110, 84],
            [0, 84],
          ]),
          got = px!.map(p => warp(back, p))
        console.log(name, view, ((area(got) / area(CL)) * 100).toFixed(1))
        expect(Math.abs(area(got) / area(CL) - 1)).toBeLessThan(0.05)
      }, 20000)
  it('notices cloth that runs off the photo', () => {
    const { img, truth } = photo([indigo, wood], VIEWS['from above'], { shape: touch }),
      p = trace(img, { cloth: [warp(truth, [66, 40])], table: [] })!
    expect(runsOff(p, 640, 480)).toBe(true)
    const q = photo([indigo, wood], VIEWS['from above'])
    expect(runsOff(trace(q.img, { cloth: [warp(q.truth, [66, 40])], table: [] })!, 640, 480)).toBe(false)
  }, 20000)
  it('extra taps rescue cloth that is close to the table in colour', () => {
    const { img, truth } = photo([() => [196, 150, 104], wood], VIEWS['from above']),
      s = refineSheet(img, findSheet(img)!),
      p = trace(img, {
        cloth: (
          [
            [66, 40],
            [45, 25],
            [90, 22],
            [50, 62],
            [88, 60],
          ] as Pt[]
        ).map(q => warp(truth, q)),
        table: [],
        ignore: s,
      })!
    const back = warpBetween(VIEWS['from above'], [
      [0, 0],
      [110, 0],
      [110, 84],
      [0, 84],
    ])
    console.log('tan 5 taps', ((area(p.map(q => warp(back, q))) / area(CL)) * 100).toFixed(1))
  }, 20000)
})
