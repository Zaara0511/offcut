// The layout engine. Pure code with no React and no garment knowledge, so it runs in a worker.
//
// 1. Cloth and pieces are drawn onto a 1 cm grid. A piece claims every square it touches and cloth
//    only offers squares wholly inside it, so a layout that is legal on the grid is legal in reality.
// 2. Pieces are dropped in one at a time, each into the first gap along the cloth that takes it.
// 3. The result depends on the order, so a search keeps changing the order and the way up of pieces,
//    keeping what helps (simulated annealing).
// 4. Each winner is squeezed together using exact shapes, to win back what the grid wasted.
import { Pt, area, bounds, contains, hitsCircle, overlaps, place } from './geometry'

export type Bed = {
  poly: Pt[]
  grain: 0 | 90
  roll: boolean
  oneWay?: boolean
  flaws: { at: Pt; r: number }[]
  /** Places already cut out. */ gaps?: Pt[][]
}
/** free: may also lie across the grain, like a collar or strap. */
export type Item = { id: string; poly: Pt[]; flip: boolean; free: boolean }
export type Spot = { id: string; on: boolean; x: number; y: number; rot: number }
/**
 * score guides the search, with a nudge towards tidy layouts. value decides the winner: pieces placed, then the
 * length of cloth used, with tidiness only to break a tie.
 */
export type Layout = { spots: Spot[]; placed: number; reach: number; score: number; value: number }

type Spans = Map<number, [number, number][]>
/** For each grid row, the x ranges a polygon covers. `touch`: any contact counts; otherwise only full cover. */
function raster(p: Pt[], touch: boolean): Spans {
  const b = bounds(p),
    out: Spans = new Map()
  for (let row = Math.floor(b.y0); row < Math.ceil(b.y1); row++) {
    const ys = [
      row + 1e-4,
      row + 0.25,
      row + 0.5,
      row + 0.75,
      row + 1 - 1e-4,
      ...p.filter(v => v[1] > row && v[1] < row + 1).flatMap(v => [v[1] - 1e-4, v[1] + 1e-4]),
    ]
    const cells = new Map<number, number>()
    for (const y of ys) {
      const xs: number[] = []
      p.forEach(([x, v], i) => {
        const [x2, v2] = p[(i + 1) % p.length]
        if (v > y !== v2 > y) xs.push(x + ((y - v) / (v2 - v)) * (x2 - x))
      })
      xs.sort((m, n) => m - n)
      const hit = new Set<number>()
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const from = touch ? Math.floor(xs[i] + 1e-6) : Math.ceil(xs[i] - 1e-6),
          to = touch ? Math.ceil(xs[i + 1] - 1e-6) : Math.floor(xs[i + 1] + 1e-6)
        for (let c = from; c < to; c++) hit.add(c)
      }
      hit.forEach(c => cells.set(c, (cells.get(c) ?? 0) + 1))
    }
    const keep = [...cells]
        .filter(([, n]) => touch || n === ys.length)
        .map(([c]) => c)
        .sort((m, n) => m - n),
      spans: [number, number][] = []
    for (const c of keep) {
      const last = spans[spans.length - 1]
      if (last && last[1] === c) last[1]++
      else spans.push([c, c + 1])
    }
    if (spans.length) out.set(row, spans)
  }
  return out
}
function stamp(
  taken: Uint8Array,
  sums: Uint16Array,
  W: number,
  H: number,
  s: Spans,
  v: number,
  dx: number,
  dy: number,
) {
  s.forEach((spans, r) => {
    const row = r + dy
    if (row < 0 || row >= H) return
    let first = W
    for (const [a, b] of spans) {
      const from = Math.max(0, a + dx)
      first = Math.min(first, from)
      taken.fill(v, row * W + from, row * W + Math.max(0, Math.min(W, b + dx)))
    }
    const k = row * (W + 1),
      n = row * W
    for (let c = first, t = sums[k + first]; c < W; c++) sums[k + c + 1] = t += taken[n + c]
  })
}
type Grid = { X: number; Y: number; W: number; H: number; taken: Uint8Array; sums: Uint16Array }
/** The empty cloth as a grid (1 = can't be used), with running totals per row. Worked out once per cloth. */
const grids = new WeakMap<Bed, Grid>()
function gridOf(bed: Bed): Grid {
  let g = grids.get(bed)
  if (g) return g
  const b = bounds(bed.poly),
    X = Math.floor(b.x0),
    Y = Math.floor(b.y0),
    W = Math.ceil(b.x1) - X,
    H = Math.ceil(b.y1) - Y
  g = { X, Y, W, H, taken: new Uint8Array(W * H).fill(1), sums: new Uint16Array((W + 1) * H) }
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) g.sums[r * (W + 1) + c + 1] = c + 1
  stamp(g.taken, g.sums, W, H, raster(bed.poly, false), 0, -X, -Y)
  for (const { at, r } of bed.flaws)
    stamp(
      g.taken,
      g.sums,
      W,
      H,
      raster(
        Array.from({ length: 24 }, (_, i): Pt => [
          at[0] + Math.cos((i * Math.PI) / 12) * (r + 0.3),
          at[1] + Math.sin((i * Math.PI) / 12) * (r + 0.3),
        ]),
        true,
      ),
      1,
      -X,
      -Y,
    )
  for (const p of bed.gaps ?? []) stamp(g.taken, g.sums, W, H, raster(p, true), 1, -X, -Y)
  grids.set(bed, g)
  return g
}

type Form = { rot: number; s: Spans; flat: Int32Array; w: number; h: number; ox: number; oy: number }
export type Plan = { order: number[]; way: number[]; sideways: boolean }
const legal = (o: Pt[], bed: Bed, others: Pt[][]) =>
  contains(bed.poly, o) &&
  !bed.flaws.some(f => hitsCircle(o, f.at, f.r)) &&
  !bed.gaps?.some(p => overlaps(o, p)) &&
  !others.some(q => overlaps(o, q))

export function nester(bed: Bed, items: Item[], fixed: Pt[][]) {
  const g = gridOf(bed),
    { X, Y, W, H } = g,
    base = { taken: g.taken.slice(), sums: g.sums.slice() }
  for (const f of fixed) stamp(base.taken, base.sums, W, H, raster(f, true), 1, -X, -Y)
  const forms: Form[][] = items.map(it =>
    (bed.oneWay ? [0] : it.free ? [0, 180, 90] : [0, 180]).map(turn => {
      const rot = bed.grain + turn,
        o = place(it.poly, { x: 0, y: 0, rot, flip: it.flip }),
        b = bounds(o),
        ox = -b.x0,
        oy = -b.y0,
        s = raster(
          o.map(([x, y]): Pt => [x + ox, y + oy]),
          true,
        )
      return {
        rot,
        s,
        flat: Int32Array.from([...s].flatMap(([r, v]) => v.flatMap(([a, z]) => [r * (W + 1) + a, r * (W + 1) + z]))),
        w: Math.ceil(b.x1 - b.x0),
        h: Math.ceil(b.y1 - b.y0),
        ox,
        oy,
      }
    }),
  )
  const at = (i: number, s: Spot) => place(items[i].poly, { x: s.x, y: s.y, rot: s.rot, flip: items[i].flip })
  const rate = (spots: Spot[]): Layout => {
    let placed = 0,
      x = 0,
      y = 0,
      drift = 0
    spots.forEach((s, i) => {
      if (s.on) {
        const b = bounds(at(i, s))
        placed++
        x = Math.max(x, b.x1 - X)
        y = Math.max(y, b.y1 - Y)
        drift += bed.roll ? b.x1 - X : (b.y1 - Y) / H
      }
    })
    // On a roll, shorter is better. On a scrap, leaving one clear end is better. Drift breaks ties.
    const reach = bed.roll ? x : Math.min(x / W, y / H),
      cost = bed.roll ? x + (drift / (items.length || 1)) * 0.05 : reach * 100 + drift * 0.05
    const length = bed.roll ? x : reach * 100
    return { spots, placed, reach, score: placed * 1e5 - cost, value: placed * 1e5 - length - (cost - length) * 0.01 }
  }
  const taken = new Uint8Array(base.taken.length),
    sums = new Uint16Array(base.sums.length)
  /** Drops the pieces in the given order. way[i] of -1 lets piece i lie whichever way up fits first. */
  const build = ({ order, way, sideways }: Plan): Layout => {
    taken.set(base.taken)
    sums.set(base.sums)
    const spots: Spot[] = items.map(i => ({ id: i.id, on: false, x: 0, y: 0, rot: bed.grain }))
    for (const n of order) {
      let best: { f: Form; m: number; i: number; j: number } | null = null
      const all = forms[n]
      for (const f of way[n] >= 0 && way[n] < all.length ? [all[way[n]]] : all) {
        // Work along a roll from its cut end. On a scrap, work from the top or from the left.
        const mains = sideways ? W - f.w : H - f.h,
          crosses = sideways ? H - f.h : W - f.w,
          { flat } = f
        search: for (let m = 0; m <= mains; m++) {
          if (best && m >= best.m) break
          for (let c = 0; c <= crosses; c++) {
            const i = sideways ? m : c,
              j = sideways ? c : m,
              k = j * (W + 1) + i
            let free = true
            for (let q = 0; q < flat.length; q += 2)
              if (sums[k + flat[q]] !== sums[k + flat[q + 1]]) {
                free = false
                break
              }
            if (free) {
              best = { f, m, i, j }
              break search
            }
          }
        }
      }
      if (!best) continue
      stamp(taken, sums, W, H, best.f.s, 1, best.i, best.j)
      spots[n] = { id: items[n].id, on: true, x: X + best.i + best.f.ox, y: Y + best.j + best.f.oy, rot: best.f.rot }
    }
    return rate(spots)
  }
  /** Slides pieces together, towards the start of the cloth, as far as their true shapes allow. */
  const squeeze = (l: Layout): Layout => {
    const spots = l.spots.map(s => ({ ...s })),
      o = spots.map((s, i) => at(i, s)),
      on = spots.map((_, i) => i).filter(i => spots[i].on)
    const along: Pt = bed.roll ? [-1, 0] : [0, -1],
      across: Pt = bed.roll ? [0, -1] : [-1, 0]
    for (let round = 0; round < 3; round++) {
      let moved = false
      for (const i of [...on].sort((a, b) =>
        bed.roll ? bounds(o[a]).x0 - bounds(o[b]).x0 : bounds(o[a]).y0 - bounds(o[b]).y0,
      )) {
        const rest = [...fixed, ...on.filter(j => j !== i).map(j => o[j])]
        for (const d of [along, across])
          for (const step of [1.5, 0.5, 0.15])
            for (let n = 0; n < 12; n++) {
              const t = { ...spots[i], x: spots[i].x + d[0] * step, y: spots[i].y + d[1] * step },
                p = at(i, t)
              if (!legal(p, bed, rest)) break
              spots[i] = t
              o[i] = p
              moved = true
            }
      }
      if (!moved) break
    }
    const out = rate(spots)
    return out.value > l.value ? out : l
  }
  const size = items.map(i => {
      const b = bounds(i.poly)
      return { a: area(i.poly), l: b.y1 - b.y0, w: b.x1 - b.x0 }
    }),
    ids = items.map((_, i) => i),
    any = items.map(() => -1)
  const starts: Plan[] = [
    ids.slice().sort((a, b) => size[b].a - size[a].a),
    ids.slice().sort((a, b) => size[b].l - size[a].l || size[b].a - size[a].a),
    ids.slice().sort((a, b) => size[b].w - size[a].w || size[b].a - size[a].a),
  ].flatMap(order => (bed.roll ? [true] : [false, true]).map(sideways => ({ order, way: any, sideways })))
  /** Straight rows, longest piece first: the simple method, as a real layout on an empty roll. */
  const inRows = (): Layout | null => {
    if (!bed.roll || fixed.length || !items.length) return null
    const width = bounds(bed.poly).y1
    const rows: { x: number; y: number }[] = []
    const spots: Spot[] = items.map(i => ({ id: i.id, on: false, x: 0, y: 0, rot: bed.grain }))
    let reach = 0
    for (const n of ids.slice().sort((a, b) => size[b].l - size[a].l)) {
      const { l, w } = size[n]
      let row = rows.find(r => r.y + w <= width)
      if (!row) {
        rows.push((row = { x: reach, y: 0 }))
        reach += l
      }
      const b = bounds(place(items[n].poly, { x: 0, y: 0, rot: bed.grain, flip: items[n].flip }))
      spots[n] = { ...spots[n], on: true, x: row.x - b.x0, y: row.y - b.y0 }
      row.y += w
    }
    const outlines = spots.map((s, i) => at(i, s))
    return outlines.every((o, i) =>
      legal(
        o,
        bed,
        outlines.filter((_, j) => j !== i),
      ),
    )
      ? rate(spots)
      : null
  }
  /** The quick answer: a few sensible orders, best one kept. */
  const quick = () => {
    let b: Layout | null = null,
      p = starts[0]
    for (const s of starts) {
      const l = build(s)
      if (!b || l.score > b.score) {
        b = l
        p = s
      }
    }
    // Never lose to the simple method: if straight rows happen to be better, start from those.
    const rows = inRows()
    if (rows && rows.value > squeeze(b!).value) b = rows
    return { layout: b!, plan: p }
  }
  return { build, squeeze, quick, rate, forms }
}

/** Keeps improving a layout. Yields after every try, so the caller decides when to stop. */
export function* search(
  bed: Bed,
  items: Item[],
  fixed: Pt[][],
  seed = 1,
): Generator<{ best: Layout; better: boolean; tries: number }> {
  let r = (seed * 7919) % 2147483647 || 1
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647,
    n = items.length,
    e = nester(bed, items, fixed),
    first = e.quick()
  let best = e.squeeze(first.layout),
    top = first.layout.score,
    plan = first.plan,
    now = first.layout.score,
    tries = 0
  yield { best, better: true, tries }
  if (n < 1) return
  for (;;) {
    tries++
    const order = [...plan.order],
      way = [...plan.way]
    let { sideways } = plan
    for (let k = rnd() < 0.3 ? 2 : 1; k > 0; k--) {
      const a = Math.floor(rnd() * n),
        b = Math.floor(rnd() * n),
        t = rnd()
      if (t < 0.4) [order[a], order[b]] = [order[b], order[a]]
      else if (t < 0.7) order.splice(b, 0, order.splice(a, 1)[0])
      else if (t < 0.95 || bed.roll) way[a] = Math.floor(rnd() * (e.forms[a].length + 1)) - 1
      else sideways = !sideways
    }
    const next = { order, way, sideways },
      l = e.build(next),
      heat = Math.max(0.4, 9 * 0.992 ** tries)
    if (l.score > now || rnd() < Math.exp((l.score - now) / heat)) {
      plan = next
      now = l.score
    }
    let better = false
    // The grid hides small differences, so squeeze anything close to the best before judging it.
    if (l.score > top - 1.5) {
      const s = e.squeeze(l)
      if (s.value > best.value + 0.02) {
        best = s
        better = true
      }
      top = Math.max(top, l.score)
    }
    yield { best, better, tries }
  }
}

/** The yardstick: every piece in its own box, longest first, laid in straight rows. Returns cm of roll used. */
export function simpleRows(items: Item[], width: number) {
  const box = items
      .map(i => {
        const b = bounds(i.poly)
        return { l: b.y1 - b.y0, w: b.x1 - b.x0 }
      })
      .sort((a, b) => b.l - a.l),
    rows: { l: number; left: number }[] = []
  for (const { l, w } of box) {
    const row = rows.find(r => r.left >= w)
    if (row) row.left -= w
    else rows.push({ l, left: width - w })
  }
  return rows.reduce((t, r) => t + r.l, 0)
}
