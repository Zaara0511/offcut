// Works out which usable pieces of cloth are left once a layout has been cut.
import { Cloth } from './data'
import { Pt, area, bounds, inside } from './geometry'
import { edgeOf, simplify } from './vision'

const CELL = 0.5
/** Smallest leftover worth keeping, in square cm (about a phone and a half), and the narrowest useful strip. */
export const KEEP = 150,
  NARROW = 4
export type Left = { edge: Pt[]; gaps: Pt[][] }

export function leftovers(cloth: Cloth, cut: Pt[][], length = 0): Left[] {
  const edge: Pt[] = cloth.roll
    ? [
        [0, 0],
        [length, 0],
        [length, bounds(cloth.poly).y1],
        [0, bounds(cloth.poly).y1],
      ]
    : (cloth.edge ?? cloth.poly)
  const b = bounds(edge),
    W = Math.ceil((b.x1 - b.x0) / CELL) + 2,
    H = Math.ceil((b.y1 - b.y0) / CELL) + 2,
    X = b.x0 - CELL,
    Y = b.y0 - CELL,
    free = new Uint8Array(W * H)
  const paint = (p: Pt[], v: number) => {
    for (let r = 0; r < H; r++) {
      const y = Y + (r + 0.5) * CELL,
        xs: number[] = []
      p.forEach(([x, q], i) => {
        const [u, w] = p[(i + 1) % p.length]
        if (q > y !== w > y) xs.push(x + ((y - q) / (w - q)) * (u - x))
      })
      xs.sort((m, n) => m - n)
      for (let i = 0; i + 1 < xs.length; i += 2)
        for (let c = Math.max(0, Math.ceil((xs[i] - X) / CELL - 0.5)); c < W && X + (c + 0.5) * CELL < xs[i + 1]; c++)
          free[r * W + c] = v
    }
  }
  const holes = [...cut, ...(cloth.gaps ?? [])]
  paint(edge, 1)
  holes.forEach(p => paint(p, 0))
  // Wear every edge back, so thin strips vanish, then grow what survives to its old size.
  const R = Math.round(NARROW / CELL / 2) - 1,
    worn = spread(free, W, H, R, true),
    seen = new Uint8Array(W * H),
    out: Left[] = []
  for (let s = 0; s < W * H; s++) {
    if (!worn[s] || seen[s]) continue
    const q = [s],
      m = new Uint8Array(W * H)
    seen[s] = m[s] = 1
    for (let n = 0; n < q.length; n++)
      for (const j of [q[n] - 1, q[n] + 1, q[n] - W, q[n] + W])
        if (worn[j] && !seen[j]) {
          seen[j] = m[j] = 1
          q.push(j)
        }
    const full = spread(m, W, H, R, false)
    for (let i = 0; i < full.length; i++) full[i] &= free[i]
    const line = simplify(edgeOf(full, W, H), 0.8).map(([x, y]): Pt => [X + x * CELL, Y + y * CELL])
    if (line.length < 3) continue
    const gaps = holes.filter(p => p.every(v => inside(v, line)))
    if (area(line) - gaps.reduce((t, p) => t + area(p), 0) >= KEEP) out.push({ edge: line, gaps })
  }
  return out.sort((a, c) => area(c.edge) - area(a.edge))
}
/** Shrinks (every neighbour within r must be set) or grows (any may be) a mask, by a square of side 2r + 1. */
function spread(m: Uint8Array, W: number, H: number, r: number, shrink: boolean) {
  const sum = new Uint32Array((W + 1) * (H + 1)),
    out = new Uint8Array(W * H),
    need = (2 * r + 1) ** 2
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      sum[(y + 1) * (W + 1) + x + 1] =
        m[y * W + x] + sum[y * (W + 1) + x + 1] + sum[(y + 1) * (W + 1) + x] - sum[y * (W + 1) + x]
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - r),
        x1 = Math.min(W, x + r + 1),
        y0 = Math.max(0, y - r),
        y1 = Math.min(H, y + r + 1),
        n = sum[y1 * (W + 1) + x1] - sum[y0 * (W + 1) + x1] - sum[y1 * (W + 1) + x0] + sum[y0 * (W + 1) + x0]
      out[y * W + x] = +(shrink ? n === need : n > 0)
    }
  return out
}

/** Moves a leftover to the corner of its own table. Cloth from a roll is turned so its threads run up and down. */
export function settle(l: Left, turn: boolean, pad = 9) {
  const spin = ([x, y]: Pt): Pt => (turn ? [-y, x] : [x, y]),
    b = bounds(l.edge.map(spin)),
    go = (p: Pt): Pt => {
      const [x, y] = spin(p)
      return [x - b.x0 + pad, y - b.y0 + pad]
    }
  return { edge: l.edge.map(go), gaps: l.gaps.map(g => g.map(go)), go }
}
