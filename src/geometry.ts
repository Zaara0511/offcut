// All measurements are in centimetres.
export type Pt = [number, number]
export type Placed = { x: number; y: number; rot: number; flip: boolean }

/** Turns a small subset of SVG path syntax (M, L, Q, Z) into a polygon. */
export function pathToPoly(d: string, scale = 1): Pt[] {
  const out: Pt[] = []
  for (const [, cmd, args] of d.matchAll(/([MLQZ])([^MLQZ]*)/g)) {
    const n = (args.match(/-?[\d.]+/g) ?? []).map(Number)
    if (cmd === 'Q') {
      const [ax, ay] = out[out.length - 1]
      for (let i = 1; i <= 12; i++) {
        const t = i / 12,
          u = 1 - t
        out.push([u * u * ax + 2 * u * t * n[0] + t * t * n[2], u * u * ay + 2 * u * t * n[1] + t * t * n[3]])
      }
    } else for (let i = 0; i < n.length; i += 2) out.push([n[i], n[i + 1]])
  }
  return out.map(([x, y]) => [x * scale, y * scale])
}

export const toPath = (p: Pt[], places = 2) =>
  'M' + p.map(([x, y]) => `${x.toFixed(places)} ${y.toFixed(places)}`).join('L') + 'Z'

export function bounds(p: Pt[]) {
  const xs = p.map(q => q[0]),
    ys = p.map(q => q[1])
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }
}

/** Moves a polygon so the middle of its bounding box is at 0,0. */
export function centre(p: Pt[]): Pt[] {
  const b = bounds(p),
    cx = (b.x0 + b.x1) / 2,
    cy = (b.y0 + b.y1) / 2
  return p.map(([x, y]) => [x - cx, y - cy])
}

export function area(p: Pt[]) {
  let s = 0
  p.forEach(([x, y], i) => {
    const [u, v] = p[(i + 1) % p.length]
    s += x * v - u * y
  })
  return Math.abs(s) / 2
}

export function place(p: Pt[], { x, y, rot, flip }: Placed): Pt[] {
  const a = (rot * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a),
    f = flip ? -1 : 1
  return p.map(([u, v]) => [x + u * f * c - v * s, y + u * f * s + v * c])
}

export function inside([x, y]: Pt, p: Pt[]) {
  let hit = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i],
      [xj, yj] = p[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
  }
  return hit
}

const side = (a: Pt, b: Pt, c: Pt) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

function edgesCross(p: Pt[], q: Pt[]) {
  for (let i = 0; i < p.length; i++) {
    const a = p[i],
      b = p[(i + 1) % p.length]
    for (let j = 0; j < q.length; j++) {
      const c = q[j],
        d = q[(j + 1) % q.length]
      if (side(a, b, c) * side(a, b, d) < -1e-6 && side(c, d, a) * side(c, d, b) < -1e-6) return true
    }
  }
  return false
}

/** A point safely inside the shape, even when its centre is outside (a collar). */
export function innerPoint(p: Pt[]): Pt {
  const b = bounds(p)
  let best: Pt = p[0],
    width = -1
  for (const f of [0.31, 0.5, 0.69]) {
    const y = b.y0 + (b.y1 - b.y0) * f,
      xs: number[] = []
    p.forEach(([x, v], i) => {
      const [x2, v2] = p[(i + 1) % p.length]
      if (v > y !== v2 > y) xs.push(x + ((y - v) / (v2 - v)) * (x2 - x))
    })
    xs.sort((m, n) => m - n)
    for (let i = 0; i + 1 < xs.length; i += 2)
      if (xs[i + 1] - xs[i] > width) {
        width = xs[i + 1] - xs[i]
        best = [(xs[i] + xs[i + 1]) / 2, y]
      }
  }
  return best
}

/** Corners pulled in by 1%, so pieces that only touch don't count as overlapping. */
function probes(p: Pt[]): Pt[] {
  const c = innerPoint(p)
  return [c, ...p.map(([x, y]): Pt => [x + (c[0] - x) * 0.01, y + (c[1] - y) * 0.01])]
}

export function overlaps(p: Pt[], q: Pt[]) {
  const a = bounds(p),
    b = bounds(q)
  if (a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0) return false
  return edgesCross(p, q) || probes(p).some(v => inside(v, q)) || probes(q).some(v => inside(v, p))
}

export const contains = (outer: Pt[], p: Pt[]) => !edgesCross(outer, p) && probes(p).every(v => inside(v, outer))

export function hitsCircle(p: Pt[], [cx, cy]: Pt, r: number) {
  if (inside([cx, cy], p)) return true
  return p.some(([x, y], i) => {
    const [u, v] = p[(i + 1) % p.length],
      dx = u - x,
      dy = v - y
    const t = Math.max(0, Math.min(1, ((cx - x) * dx + (cy - y) * dy) / (dx * dx + dy * dy || 1)))
    return Math.hypot(x + t * dx - cx, y + t * dy - cy) < r
  })
}

/** Point a fraction t (0 to 1) of the way round a polygon, with travel angle in degrees. */
export function pointAlong(p: Pt[], t: number) {
  const len = p.map(([x, y], i) => {
    const [u, v] = p[(i + 1) % p.length]
    return Math.hypot(u - x, v - y)
  })
  let left = Math.min(t, 0.9999) * len.reduce((a, b) => a + b, 0),
    i = 0
  while (left > len[i]) left -= len[i++]
  const [x, y] = p[i],
    [u, v] = p[(i + 1) % p.length],
    f = left / (len[i] || 1)
  return { x: x + (u - x) * f, y: y + (v - y) * f, angle: (Math.atan2(v - y, u - x) * 180) / Math.PI }
}

/** Grows a polygon outwards by d: used to add the seam allowance. */
export function grow(p: Pt[], d: number): Pt[] {
  const q = p.filter(([x, y], i) => {
    const [u, v] = p[(i + 1) % p.length]
    return Math.hypot(u - x, v - y) > 1e-3
  })
  const signed = q.reduce((s, [x, y], i) => {
    const [u, v] = q[(i + 1) % q.length]
    return s + x * v - u * y
  }, 0)
  const k = signed > 0 ? 1 : -1,
    n = q.length
  const normal = (a: Pt, b: Pt): Pt => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    return [((b[1] - a[1]) / l) * k, (-(b[0] - a[0]) / l) * k]
  }
  return q.map((c, i) => {
    const m = normal(q[(i + n - 1) % n], c),
      o = normal(c, q[(i + 1) % n])
    const f = d / Math.max(0.35, 1 + m[0] * o[0] + m[1] * o[1])
    return [c[0] + (m[0] + o[0]) * f, c[1] + (m[1] + o[1]) * f]
  })
}
