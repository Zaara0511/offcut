// Turns garments into printable paper: full-size patterns split across A4 pages, and a one-look cutting plan.
import { Cloth, Order, Piece, partOf, partsOf } from './data'
import { Pt, bounds, innerPoint, overlaps, place } from './geometry'
import { garment } from './garments'
import { outline, shapes, toBuy } from './layout'
import { Bed, Item, nester } from './nest'
import { Ink, Pdf, Raster } from './pdf'

/** The part of each A4 page that carries pattern. The rest is margin that every printer can manage. */
export const TILE = { w: 18, h: 26, left: 1.5, top: 1.6, bleed: 0.6 }
const INK: Ink = [23, 35, 31],
  PINK: Ink = [200, 31, 85],
  GREY: Ink = [150, 156, 153],
  PALE: Ink = [228, 230, 228]
export const orderName = (o: Order) => {
  const g = garment(o.garment)
  return `${g.group === 'Women' || g.group === 'Men' ? `${g.group}'s ` : ''}${g.name}`
}
export const orderSize = (o: Order) =>
  o.size && o.size !== 'As scanned'
    ? `size ${o.size}`
    : o.who
      ? `${o.who}'s size`
      : o.size
        ? 'as scanned'
        : 'custom size'

export type Sheet = {
  id: string
  name: string
  note: string
  cut: string
  fold: boolean
  poly: Pt[]
  stitch: Pt[]
  darts: Pt[][]
  turn: number
  at: Pt
  upright: boolean
}
export type Tile = { col: number; row: number; label: string }
export type Book = { sheets: Sheet[]; tiles: Tile[]; cols: number; rows: number }

const even = (p: Pt[]) => p.every(([x, y]) => p.some(([u, v]) => Math.abs(u + x) < 0.12 && Math.abs(v - y) < 0.12))
/** Keeps the half of an outline to the right of the fold. */
function half(p: Pt[]): Pt[] {
  const out: Pt[] = []
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length]
    if (a[0] >= 0) out.push(a)
    if (a[0] >= 0 !== b[0] >= 0) out.push([0, a[1] + (b[1] - a[1]) * (a[0] / (a[0] - b[0]))])
  })
  return out.filter((a, i) => {
    const b = out[(i + 1) % out.length]
    return Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-6
  })
}
/** Lays every different piece on a big sheet of paper, then finds the paper width that needs the fewest pages. */
export function makeBook(orders: Order[], folds: boolean): Book {
  const raw = orders.flatMap(o =>
    partsOf(o).map(p => {
      const b = bounds(p.poly),
        fold = folds && b.x1 - b.x0 > 14 && even(p.poly),
        line = (q: Pt[]) => (fold ? half(q) : q)
      return {
        id: `${o.id}-${p.key}`,
        name: p.name,
        note: `${orderName(o)}, ${orderSize(o)}`,
        cut: `Cut ${p.qty}${p.mirror && p.qty > 1 ? ', half of them flipped' : ''}`,
        fold,
        poly: line(p.poly),
        stitch: line(p.stitch),
        darts: fold ? p.darts.filter(d => d.every(q => q[0] >= -0.01)) : p.darts,
        anyWay: p.anyWay,
      }
    }),
  )
  const items: Item[] = raw.map(r => ({ id: r.id, poly: r.poly, flip: false, free: true }))
  let best: Book | null = null
  for (let k = 1; k <= 7; k++) {
    const w = TILE.h * k,
      L = 1600,
      bed: Bed = {
        poly: [
          [0, 0],
          [L, 0],
          [L, w],
          [0, w],
        ],
        grain: 90,
        roll: true,
        flaws: [],
      },
      spots = nester(bed, items, []).quick().layout.spots
    if (spots.some(s => !s.on)) continue
    const sheets = raw.map((r, i): Sheet => ({
        ...r,
        turn: spots[i].rot,
        at: [spots[i].x, spots[i].y],
        upright: !r.anyWay,
      })),
      outs = sheets.map(worldOf),
      reach = Math.max(...outs.map(o => bounds(o).x1)),
      cols = Math.ceil(reach / TILE.w - 1e-6),
      tiles: Tile[] = []
    for (let row = 0; row < k; row++)
      for (let col = 0; col < cols; col++) {
        const x = col * TILE.w,
          y = row * TILE.h,
          t: Pt[] = [
            [x + 0.05, y + 0.05],
            [x + TILE.w - 0.05, y + 0.05],
            [x + TILE.w - 0.05, y + TILE.h - 0.05],
            [x + 0.05, y + TILE.h - 0.05],
          ]
        if (outs.some(o => overlaps(t, o)))
          tiles.push({ col, row, label: `${String.fromCharCode(65 + row)}${col + 1}` })
      }
    if (!best || tiles.length < best.tiles.length) best = { sheets, tiles, cols, rows: k }
  }
  return best ?? { sheets: [], tiles: [], cols: 0, rows: 0 }
}
export const move = (s: Sheet, p: Pt[]) => place(p, { x: s.at[0], y: s.at[1], rot: s.turn, flip: false })
export const worldOf = (s: Sheet) => move(s, s.poly)
/** The fold line of a half piece, on the big sheet. */
export const foldOf = (s: Sheet): Pt[] => {
  const ys = s.poly.filter(p => Math.abs(p[0]) < 0.01).map(p => p[1])
  return move(s, [
    [0, Math.min(...ys)],
    [0, Math.max(...ys)],
  ])
}

/** The outline of a half piece as an open line that starts and ends at the fold. */
export function unfolded(p: Pt[], fold: boolean): Pt[] {
  if (!fold) return p
  // The fold is the longest side that lies on the centre line.
  let i = -1,
    longest = 0.05
  p.forEach((a, j) => {
    const b = p[(j + 1) % p.length],
      l = Math.abs(a[1] - b[1])
    if (Math.abs(a[0]) < 0.01 && Math.abs(b[0]) < 0.01 && l > longest) {
      longest = l
      i = j
    }
  })
  return i < 0 ? p : [...p.slice(i + 1), ...p.slice(0, i + 1)]
}
function drawSheet(d: Pdf, s: Sheet, ox: number, oy: number) {
  const go = (p: Pt[]) => move(s, p).map(([x, y]): Pt => [x + ox, y + oy]),
    edge = go(s.poly)
  // Never draw the fold as a cutting line: someone would cut along it.
  d.path(go(unfolded(s.poly, s.fold)), { line: INK, width: 0.06 }, s.fold)
  if (s.stitch.length) d.path(go(unfolded(s.stitch, s.fold)), { line: GREY, width: 0.025, dash: [0.3, 0.18] }, s.fold)
  for (const t of s.darts) d.path(go(t), { line: PINK, width: 0.035, dash: [0.25, 0.15] }, true)
  const mid = innerPoint(edge),
    small = bounds(edge),
    wide = Math.min(small.x1 - small.x0, 16),
    size = Math.min(0.75, wide / 7, (small.y1 - small.y0) / 6)
  if (s.fold) {
    const f = foldOf(s).map(([x, y]): Pt => [x + ox, y + oy]),
      up = Math.abs(f[0][0] - f[1][0]) < 0.01,
      m: Pt = [(f[0][0] + f[1][0]) / 2, (f[0][1] + f[1][1]) / 2],
      a = Math.sign(up ? mid[0] - m[0] : mid[1] - m[1]) * 0.55
    d.path(f, { line: PINK, width: 0.09, dash: [0.9, 0.3, 0.15, 0.3] }, true)
    d.text(
      'FOLD: flip over this line for the other half',
      up ? m[0] + (a > 0 ? 0.75 : -0.35) : m[0],
      up ? m[1] : m[1] + (a > 0 ? 0.75 : -0.35),
      0.4,
      { ink: PINK, align: 'middle', bold: true, turn: up ? -90 : 0 },
    )
  }
  if (size < 0.22) return
  const rows = [
    [s.name, size, true],
    [s.cut, size * 0.62, true],
    [s.note, size * 0.52, false],
  ] as const
  let y = mid[1] - size * 0.5
  for (const [t, z, bold] of rows) {
    d.text(t, mid[0], y, Math.max(0.24, z), { align: 'middle', bold })
    y += z * 1.55 + 0.08
  }
  if (s.upright) {
    const tip = place(
      [
        [0, 0],
        [0, 5],
        [-0.35, 4.4],
        [0.35, 4.4],
      ],
      { x: mid[0], y: y + 0.2, rot: s.turn, flip: false },
    )
    if (overlapsNot(tip.slice(0, 2), edge)) {
      d.path(tip.slice(0, 2), { line: INK, width: 0.04 }, true)
      d.path([tip[2], tip[1], tip[3]], { line: INK, width: 0.04 }, true)
    }
  }
}
const overlapsNot = (l: Pt[], p: Pt[]) => {
  const b = bounds(p)
  return l.every(([x, y]) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1)
}

/** Full-size patterns: a cover page with a scale check and a map, then one page per tile. */
export function patternPdf(book: Book, title: string, raster?: Raster) {
  const d = new Pdf(`${title} pattern`, raster),
    total = book.tiles.length
  d.page()
  d.text('Offcut', 1.5, 2.9, 1.3, { bold: true, ink: PINK })
  d.text(title, 1.5, 4, 0.6, { bold: true })
  d.text(
    `Full-size pattern, ${total} A4 ${total === 1 ? 'page' : 'pages'} after this one. Draft pattern: test on spare cloth first.`,
    1.5,
    4.75,
    0.38,
  )
  const steps = [
    'Print at 100% or "Actual size". Turn off "Fit to page".',
    'Measure the square below. It must be exactly 5 cm each side. If not, change the print setting.',
    'Trim each page along its right and bottom grey lines. Overlap onto the next page until the diamonds meet.',
    'Tape the pages together using the map, then cut along the thick black lines.',
    'Pieces with a pink FOLD line are halves: place that line on folded cloth, or trace, flip and trace again.',
  ]
  steps.forEach((t, i) => {
    d.text(`${i + 1}.`, 1.5, 6.1 + i * 0.72, 0.38, { bold: true })
    d.text(t, 2.2, 6.1 + i * 0.72, 0.38)
  })
  d.box(1.5, 10.3, 5, 5, { line: INK, width: 0.05 })
  d.text('5 cm', 4, 13, 0.6, { align: 'middle', bold: true })
  d.text('Check this square', 4, 13.6, 0.34, { align: 'middle' })
  d.path(
    [
      [8, 11],
      [18, 11],
    ],
    { line: INK, width: 0.04 },
    true,
  )
  for (let i = 0; i <= 10; i++)
    d.path(
      [
        [8 + i, 11],
        [8 + i, 11 + (i % 5 ? 0.25 : 0.5)],
      ],
      { line: INK, width: 0.04 },
      true,
    )
  d.text('10 cm', 13, 12, 0.4, { align: 'middle' })
  d.text('Solid black: cut here. Grey dashes: stitch here.', 8, 13.4, 0.36)
  d.text('Arrow: along the length of the cloth.', 8, 14, 0.36)
  const s = Math.min(18 / (book.cols * TILE.w), 11.4 / (book.rows * TILE.h)),
    mx = 1.5,
    my = 16.9
  d.text('How the pages join', 1.5, 16.4, 0.5, { bold: true })
  for (const t of book.tiles)
    d.box(mx + t.col * TILE.w * s, my + t.row * TILE.h * s, TILE.w * s, TILE.h * s, {
      fill: [255, 240, 244],
      line: GREY,
      width: 0.02,
    })
  for (const q of book.sheets)
    d.path(
      worldOf(q).map(([x, y]): Pt => [mx + x * s, my + y * s]),
      { line: INK, width: 0.035 },
    )
  for (const t of book.tiles)
    d.text(
      t.label,
      mx + (t.col + 0.5) * TILE.w * s,
      my + (t.row + 0.5) * TILE.h * s + 0.12,
      Math.min(0.42, TILE.w * s * 0.32),
      { align: 'middle', bold: true, ink: PINK },
    )
  const has = new Set(book.tiles.map(t => t.label)),
    name = (r: number, c: number) => `${String.fromCharCode(65 + r)}${c + 1}`
  book.tiles.forEach((t, i) => {
    d.page()
    const { w, h, left, top, bleed } = TILE,
      ox = left - t.col * w,
      oy = top - t.row * h
    d.text(t.label, left + w / 2, top + h / 2 + 1.5, 4.4, { align: 'middle', bold: true, ink: PALE })
    d.clip(left - bleed, top - bleed, w + bleed * 2, h + bleed * 2, () => {
      for (const q of book.sheets) drawSheet(d, q, ox, oy)
    })
    d.box(left, top, w, h, { line: GREY, width: 0.02 })
    const joint = (r: number, c: number, x: number, y: number) => {
      if (has.has(name(r, c))) {
        d.path(
          [
            [x - 0.45, y],
            [x, y - 0.45],
            [x + 0.45, y],
            [x, y + 0.45],
          ],
          { line: PINK, width: 0.03 },
        )
      }
    }
    for (const f of [0.25, 0.75]) {
      joint(t.row, t.col - 1, left, top + h * f)
      joint(t.row, t.col + 1, left + w, top + h * f)
      joint(t.row - 1, t.col, left + w * f, top)
      joint(t.row + 1, t.col, left + w * f, top + h)
    }
    d.text(`${t.label}   ${title}`, left, 28.75, 0.34, { bold: true })
    d.text(`Page ${i + 1} of ${total}. Print at 100%.`, 14.2, 28.75, 0.34)
  })
  return d.bytes()
}

export type PlanRow = {
  no: number
  piece: string
  order: string
  x: number
  y: number
  w: number
  h: number
  way: string
  o: Pt[]
  mid: Pt
}
/** Each piece's distance from the cut end and side of the cloth, so it can be chalked straight on. */
export function planRows(pieces: Piece[], orders: Order[], cloth: Cloth): PlanRow[] {
  const e = bounds(cloth.edge ?? cloth.poly),
    x0 = cloth.roll ? 0 : e.x0,
    y0 = cloth.roll ? 0 : e.y0
  return pieces
    .filter(p => p.on)
    .map(p => ({ p, o: outline(p, orders) }))
    .sort((a, b) => {
      const m = bounds(a.o),
        k = bounds(b.o)
      return cloth.roll ? m.x0 - k.x0 || m.y0 - k.y0 : m.y0 - k.y0 || m.x0 - k.x0
    })
    .map(({ p, o }, i) => {
      const b = bounds(o),
        t = (((p.rot - cloth.grain) % 360) + 360) % 360,
        way = [t === 0 ? 'Top first' : t === 180 ? 'Upside down' : `Turned ${Math.round(t)}°`, p.flip ? 'flipped' : '']
          .filter(Boolean)
          .join(', '),
        order = orders.find(q => q.id === p.order)!
      return {
        no: i + 1,
        piece: partOf(p, orders).name,
        order: orderName(order),
        x: b.x0 - x0,
        y: b.y0 - y0,
        w: b.x1 - b.x0,
        h: b.y1 - b.y0,
        way,
        o,
        mid: innerPoint(o),
      }
    })
}
/** The cutting plan: the layout drawn to scale, then a table of measurements. */
export function planPdf(pieces: Piece[], orders: Order[], cloth: Cloth, title: string, raster?: Raster) {
  const d = new Pdf(`${title} cutting plan`, raster),
    rows = planRows(pieces, orders, cloth),
    s = shapes(pieces, orders),
    metres = cloth.roll ? toBuy(s, cloth) : 0,
    b = cloth.roll ? { x0: 0, y0: 0, x1: metres * 100, y1: bounds(cloth.poly).y1 } : bounds(cloth.edge ?? cloth.poly),
    W = b.x1 - b.x0,
    H = b.y1 - b.y0
  const about = cloth.roll
    ? `${metres.toFixed(2)} m of cloth, ${Math.round(H / 2.54)} inches (${H.toFixed(0)} cm) wide`
    : `${cloth.name}, ${W.toFixed(0)} x ${H.toFixed(0)} cm`
  d.page(29.7, 21)
  d.text('Cutting plan', 1.5, 2.1, 0.9, { bold: true, ink: PINK })
  d.text(title, 1.5, 3, 0.5, { bold: true })
  d.text(about, 1.5, 3.65, 0.4)
  const k = Math.min(26 / W, 14.4 / H),
    ox = 1.8 - b.x0 * k + (26 - W * k) / 2,
    oy = 4.9 - b.y0 * k,
    at = (p: Pt[]) => p.map(([x, y]): Pt => [ox + x * k, oy + y * k])
  d.path(
    at(
      cloth.roll
        ? [
            [0, 0],
            [W, 0],
            [W, H],
            [0, H],
          ]
        : (cloth.edge ?? cloth.poly),
    ),
    { fill: [232, 235, 250], line: INK, width: 0.05 },
  )
  for (const p of cloth.gaps ?? []) d.path(at(p), { fill: [255, 255, 255], line: GREY, width: 0.02, dash: [0.2, 0.15] })
  for (const f of cloth.flaws) {
    d.path(
      at(
        Array.from({ length: 24 }, (_, i): Pt => [
          f.at[0] + Math.cos((i * Math.PI) / 12) * f.r,
          f.at[1] + Math.sin((i * Math.PI) / 12) * f.r,
        ]),
      ),
      { fill: [210, 190, 180], line: PINK, width: 0.03 },
    )
  }
  for (const r of rows) {
    d.path(at(r.o), { fill: [255, 250, 247], line: INK, width: 0.035 })
    const [m] = at([r.mid]),
      z = Math.max(0.26, Math.min(0.6, Math.min(r.w, r.h) * k * 0.4))
    d.text(String(r.no), m[0], m[1] + z * 0.36, z, { align: 'middle', bold: true, ink: PINK })
    if (r.w * k > d.width(r.piece, 0.3) + 0.3 && r.h * k > z + 1)
      d.text(r.piece, m[0], m[1] + z * 0.36 + 0.42, 0.3, { align: 'middle' })
  }
  if (cloth.roll) d.text('Cut end', ox - 0.25, oy + (H * k) / 2, 0.34, { align: 'middle', turn: -90, bold: true })
  d.text(
    cloth.roll
      ? 'The cloth runs left to right. Measurements on the next page start from the cut end and the top edge.'
      : 'Measurements on the next page start from the furthest left point and the furthest top point of the scrap.',
    1.5,
    20.1,
    0.34,
  )
  const per = 20
  for (let p = 0; p < rows.length; p += per) {
    d.page(29.7, 21)
    d.text('Where each piece goes', 1.5, 2, 0.7, { bold: true, ink: PINK })
    d.text('Measure to the nearest corner of the box around each piece.', 1.5, 2.75, 0.36)
    const X = [1.5, 2.7, 7.6, 13, 17.4, 21.8, 25.6],
      cm = (v: number) => `${v.toFixed(1)} cm (${(v / 2.54).toFixed(1)} in)`
    ;[
      'No.',
      'Piece',
      'Garment',
      cloth.roll ? 'From cut end' : 'From left',
      cloth.roll ? 'From top edge' : 'From top',
      'Size, cm',
      'Which way',
    ].forEach((t, i) => d.text(t, X[i], 3.8, 0.36, { bold: true }))
    rows.slice(p, p + per).forEach((r, i) => {
      const y = 4.65 + i * 0.76
      d.path(
        [
          [1.5, y - 0.5],
          [28.2, y - 0.5],
        ],
        { line: PALE, width: 0.02 },
        true,
      )
      ;[
        String(r.no),
        r.piece,
        r.order,
        cm(Math.max(0, r.x)),
        cm(Math.max(0, r.y)),
        `${r.w.toFixed(1)} x ${r.h.toFixed(1)}`,
        r.way,
      ].forEach((t, j) => d.text(t, X[j], y, j === 6 && t.length > 14 ? 0.27 : 0.34, { bold: j < 2 }))
    })
  }
  return d.bytes()
}
