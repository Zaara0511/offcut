// Computer vision for the scanner. Pure functions on plain pixel arrays, so they
// run in the browser with no server, no AI key, and can be tested on their own.
import { Pt, area as polyArea, inside } from './geometry'

export type Pixels = { data: Uint8ClampedArray; width: number; height: number }
export type Quad = [Pt, Pt, Pt, Pt]
/** A 3 x 3 perspective transform, row by row. */
export type Warp = number[]

// ---------- Perspective ----------
/** The transform that carries four points onto four others. */
export function warpBetween(from: Pt[], to: Pt[]): Warp {
  const m = from.flatMap(([x, y], i) => {
    const [u, v] = to[i]
    return [
      [x, y, 1, 0, 0, 0, -u * x, -u * y, u],
      [0, 0, 0, x, y, 1, -v * x, -v * y, v],
    ]
  })
  for (let c = 0; c < 8; c++) {
    let p = c
    for (let r = c + 1; r < 8; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r
    ;[m[c], m[p]] = [m[p], m[c]]
    if (Math.abs(m[c][c]) < 1e-12) return [NaN, 0, 0, 0, 0, 0, 0, 0, 1]
    for (let r = 0; r < 8; r++)
      if (r !== c) {
        const f = m[r][c] / m[c][c]
        for (let k = c; k < 9; k++) m[r][k] -= f * m[c][k]
      }
  }
  return [...m.map((r, i) => r[8] / r[i]), 1]
}
export const warp = (h: Warp, [x, y]: Pt): Pt => {
  const w = h[6] * x + h[7] * y + h[8]
  return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w]
}
/** Does the transform keep every point on the near side of the horizon? */
export const sane = (h: Warp, pts: Pt[]) =>
  h.every(Number.isFinite) && pts.every(([x, y]) => h[6] * x + h[7] * y + h[8] > 0.05)

// ---------- Colour ----------
/** Converts pixels to Lab, where distances match how different two colours look. */
export function toLab({ data, width, height }: Pixels) {
  const n = width * height,
    out = new Float32Array(n * 3),
    lin = new Float32Array(256)
  for (let i = 0; i < 256; i++) {
    const c = i / 255
    lin[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  for (let i = 0; i < n; i++) {
    const r = lin[data[i * 4]],
      g = lin[data[i * 4 + 1]],
      b = lin[data[i * 4 + 2]]
    const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505),
      y = f(0.2126 * r + 0.7152 * g + 0.0722 * b),
      z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089)
    out[i * 3] = 116 * y - 16
    out[i * 3 + 1] = 500 * (x - y)
    out[i * 3 + 2] = 200 * (y - z)
  }
  return out
}

type Cluster = { c: [number, number, number]; v: number; w: number }
/** Sums up a set of pixels as a few typical colours, so prints and wood grain are both handled. */
function palette(lab: Float32Array, ids: number[], k: number): Cluster[] {
  const step = Math.max(1, Math.floor(ids.length / 2500)),
    s = ids.filter((_, i) => i % step === 0)
  if (!s.length) return []
  const d2 = (i: number, c: number[]) =>
    (lab[i * 3] - c[0]) ** 2 * 0.5 + (lab[i * 3 + 1] - c[1]) ** 2 + (lab[i * 3 + 2] - c[2]) ** 2
  const at = (i: number): [number, number, number] => [lab[i * 3], lab[i * 3 + 1], lab[i * 3 + 2]]
  // Start from well-separated colours.
  const cs = [at(s[Math.floor(s.length / 2)])],
    near = s.map(i => d2(i, cs[0]))
  while (cs.length < k) {
    const order = near.map((d, i) => [d, i]).sort((a, b) => b[0] - a[0]),
      pick = order[Math.floor(order.length * 0.03)]
    if (pick[0] < 9) break
    const c = at(s[pick[1]])
    cs.push(c)
    s.forEach((i, j) => {
      near[j] = Math.min(near[j], d2(i, c))
    })
  }
  let out: Cluster[] = []
  for (let round = 0; round < 7; round++) {
    const sum = cs.map(() => [0, 0, 0, 0, 0])
    for (const i of s) {
      let b = 0,
        bd = Infinity
      cs.forEach((c, j) => {
        const d = d2(i, c)
        if (d < bd) {
          bd = d
          b = j
        }
      })
      const t = sum[b]
      t[0] += lab[i * 3]
      t[1] += lab[i * 3 + 1]
      t[2] += lab[i * 3 + 2]
      t[3]++
      t[4] += bd
    }
    out = []
    sum.forEach((t, j) => {
      if (t[3]) {
        cs[j] = [t[0] / t[3], t[1] / t[3], t[2] / t[3]]
        out.push({ c: cs[j], v: Math.max(12, t[4] / t[3] / 1.5), w: t[3] / s.length })
      }
    })
  }
  return out
}
function unlikely(lab: Float32Array, i: number, p: Cluster[]) {
  let best = 60
  for (const { c, v, w } of p) {
    const d =
      ((lab[i * 3] - c[0]) ** 2 * 0.5 + (lab[i * 3 + 1] - c[1]) ** 2 + (lab[i * 3 + 2] - c[2]) ** 2) / (2 * v) +
      1.5 * Math.log(v) -
      Math.log(w)
    if (d < best) best = d
  }
  return best
}

// ---------- Masks ----------
function blur(a: Float32Array, w: number, h: number, r: number) {
  const t = new Float32Array(a.length),
    out = new Float32Array(a.length)
  for (let y = 0; y < h; y++) {
    let s = 0,
      n = 0
    for (let x = -r; x < w; x++) {
      if (x + r < w) {
        s += a[y * w + x + r]
        n++
      }
      if (x - r - 1 >= 0) {
        s -= a[y * w + x - r - 1]
        n--
      }
      if (x >= 0) t[y * w + x] = s / n
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0,
      n = 0
    for (let y = -r; y < h; y++) {
      if (y + r < h) {
        s += t[(y + r) * w + x]
        n++
      }
      if (y - r - 1 >= 0) {
        s -= t[(y - r - 1) * w + x]
        n--
      }
      if (y >= 0) out[y * w + x] = s / n
    }
  }
  return out
}
/** Spreads out from `starts` through pixels where `ok` holds. */
function flood(ok: (i: number) => boolean, w: number, h: number, starts: number[]) {
  const seen = new Uint8Array(w * h),
    q: number[] = []
  for (const s of starts)
    if (!seen[s] && ok(s)) {
      seen[s] = 1
      q.push(s)
    }
  for (let n = 0; n < q.length; n++) {
    const i = q[n],
      x = i % w,
      y = (i - x) / w
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1])
      if (j >= 0 && !seen[j] && ok(j)) {
        seen[j] = 1
        q.push(j)
      }
  }
  return { seen, q }
}
const rim = (w: number, h: number) => {
  const r: number[] = []
  for (let x = 0; x < w; x++) r.push(x, (h - 1) * w + x)
  for (let y = 0; y < h; y++) r.push(y * w, y * w + w - 1)
  return r
}

/** Follows the outer edge of a mask, returning pixel-corner coordinates. */
export function edgeOf(mask: Uint8Array, w: number, h: number): Pt[] {
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1
  const start = mask.indexOf(1)
  if (start < 0) return []
  let x = start % w,
    y = Math.floor(start / w),
    d = 0
  const x0 = x,
    y0 = y,
    out: Pt[] = []
  // Walk along pixel borders keeping the shape on the right-hand side. d: 0 right, 1 down, 2 left, 3 up.
  do {
    out.push([x, y])
    if (d === 0) x++
    else if (d === 1) y++
    else if (d === 2) x--
    else y--
    const ahead = [
      [0, -1, 0, 0],
      [0, 0, -1, 0],
      [-1, 0, -1, -1],
      [-1, -1, 0, -1],
    ][d]
    const left = on(x + ahead[0], y + ahead[1]),
      right = on(x + ahead[2], y + ahead[3])
    if (left && right) d = (d + 3) % 4
    else if (!right) d = (d + 1) % 4
  } while ((x !== x0 || y !== y0) && out.length < w * h)
  return out
}
/** Drops points that lie within `e` of a straight line between their neighbours. */
export function simplify(p: Pt[], e: number): Pt[] {
  if (p.length < 4) return p
  const far = (a: Pt, b: Pt, q: Pt) => {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      l = Math.hypot(dx, dy)
    return l < 1e-9 ? Math.hypot(q[0] - a[0], q[1] - a[1]) : Math.abs(dy * (q[0] - a[0]) - dx * (q[1] - a[1])) / l
  }
  const cut = (a: number, b: number): Pt[] => {
    let m = -1,
      d = e
    for (let i = a + 1; i < b; i++) {
      const f = far(p[a], p[b % p.length], p[i])
      if (f > d) {
        d = f
        m = i
      }
    }
    return m < 0 ? [p[a]] : [...cut(a, m), ...cut(m, b)]
  }
  let j = 0,
    best = 0
  p.forEach((q, i) => {
    const d = Math.hypot(q[0] - p[0][0], q[1] - p[0][1])
    if (d > best) {
      best = d
      j = i
    }
  })
  return [...cut(0, j), ...cut(j, p.length)]
}

// ---------- Tracing the cloth ----------
export type Hints = { cloth: Pt[]; table: Pt[]; ignore?: Pt[] }
/**
 * Separates cloth from table. It learns the colours near each tap and around the photo's edge,
 * labels every pixel, then relearns from its own answer a few times. Returns an outline in pixels.
 */
export function trace(img: Pixels, hints: Hints): Pt[] | null {
  const { width: w, height: h } = img,
    n = w * h,
    lab = toLab(img),
    near = Math.min(w, h)
  const disc = (p: Pt[], r: number) => {
    const out: number[] = []
    for (const [cx, cy] of p)
      for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, cy + r); y++)
        for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, cx + r); x++)
          if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) out.push(y * w + x)
    return out
  }
  const seeds = disc(hints.cloth, near * 0.07),
    away = disc(hints.table, near * 0.035),
    force = new Int8Array(n)
  const skip = new Uint8Array(n)
  if (hints.ignore)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) if (inside([x + 0.5, y + 0.5], hints.ignore)) skip[y * w + x] = 1
  disc(hints.cloth, near * 0.012).forEach(i => {
    force[i] = 1
  })
  disc(hints.table, near * 0.02).forEach(i => {
    force[i] = -1
  })
  const band = Math.max(2, Math.round(near * 0.03)),
    border: number[] = []
  for (let i = 0; i < n; i++) {
    const x = i % w,
      y = (i - x) / w
    if ((x < band || y < band || x >= w - band || y >= h - band) && !skip[i]) border.push(i)
  }
  let fg = seeds.filter(i => !skip[i] && force[i] >= 0),
    bg = [...border, ...away],
    mask = new Uint8Array(n)
  const taps = hints.cloth.map(
    ([x, y]) => Math.min(h - 1, Math.max(0, Math.floor(y))) * w + Math.min(w - 1, Math.max(0, Math.floor(x))),
  )
  for (const r of [5, 4, 3, 2, 1]) {
    const a = palette(lab, fg, 8),
      b = palette(lab, bg, 8)
    if (!a.length || !b.length) return null
    const score = new Float32Array(n)
    for (let i = 0; i < n; i++)
      score[i] = force[i]
        ? force[i] * 40
        : skip[i]
          ? -6
          : Math.max(-6, Math.min(6, unlikely(lab, i, b) - unlikely(lab, i, a)))
    const s = blur(blur(score, w, h, r), w, h, r)
    const { seen, q } = flood(i => s[i] > 0, w, h, taps)
    if (q.length < n * 0.002) return null
    // Anything the outside can't reach is inside the cloth: this fills light patches in a print.
    const out = flood(i => !seen[i], w, h, rim(w, h)).seen
    mask = Uint8Array.from(out, v => (v ? 0 : 1))
    const inner = blur(Float32Array.from(mask), w, h, 3)
    fg = []
    bg = [...away]
    for (let i = 0; i < n; i++)
      if (!skip[i]) {
        if (inner[i] > 0.99 && force[i] >= 0) fg.push(i)
        else if (inner[i] < 0.01 && force[i] <= 0) bg.push(i)
      }
    if (fg.length < 50) return null
  }
  // Shave off hair-thin leaks along table joints or shadows.
  const thin = blur(Float32Array.from(mask), w, h, 2),
    core = flood(i => thin[i] > 0.5, w, h, taps).seen
  const edge = edgeOf(core, w, h)
  return edge.length < 20 ? null : simplify(smooth(edge), Math.max(1, near * 0.003))
}
const smooth = (p: Pt[]): Pt[] =>
  p.map((_, i) => {
    const k = [-2, -1, 0, 1, 2].map(d => p[(i + d + p.length) % p.length])
    return [k.reduce((s, q) => s + q[0], 0) / 5, k.reduce((s, q) => s + q[1], 0) / 5]
  })

// ---------- Finding the reference sheet ----------
function hull(p: Pt[]): Pt[] {
  const s = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    half = (q: Pt[]) => {
      const o: Pt[] = []
      for (const c of q) {
        while (
          o.length > 1 &&
          (o[o.length - 1][0] - o[o.length - 2][0]) * (c[1] - o[o.length - 2][1]) -
            (o[o.length - 1][1] - o[o.length - 2][1]) * (c[0] - o[o.length - 2][0]) <=
            0
        )
          o.pop()
        o.push(c)
      }
      return o.slice(0, -1)
    }
  return [...half(s), ...half([...s].reverse())]
}
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])
/** Best straight line through points, as a middle and a direction. */
function line(p: Pt[]) {
  const mx = p.reduce((s, q) => s + q[0], 0) / p.length,
    my = p.reduce((s, q) => s + q[1], 0) / p.length
  let xx = 0,
    xy = 0,
    yy = 0
  for (const [x, y] of p) {
    xx += (x - mx) ** 2
    xy += (x - mx) * (y - my)
    yy += (y - my) ** 2
  }
  const a = 0.5 * Math.atan2(2 * xy, xx - yy)
  return { mx, my, dx: Math.cos(a), dy: Math.sin(a) }
}
/** Orders corners clockwise with the first side the long one, as the reference sheet is described. */
export function longSideFirst(q: Quad): Quad {
  const cw =
    q[0][0] * (q[1][1] - q[3][1]) +
      q[1][0] * (q[2][1] - q[0][1]) +
      q[2][0] * (q[3][1] - q[1][1]) +
      q[3][0] * (q[0][1] - q[2][1]) >
    0
      ? q
      : ([q[3], q[2], q[1], q[0]] as Quad)
  return dist(cw[0], cw[1]) + dist(cw[2], cw[3]) >= dist(cw[1], cw[2]) + dist(cw[3], cw[0])
    ? cw
    : [cw[1], cw[2], cw[3], cw[0]]
}
/** Looks for a plain white four-sided sheet, and pins its corners to a fraction of a pixel. */
export function findSheet(img: Pixels): Quad | null {
  // Under a yellow bulb or in a dim room, paper isn't white in the photo. If the plain look finds
  // nothing, correct the light so the brightest things count as white, then look again.
  return sheetIn(img) ?? sheetIn(whiten(img, 1)) ?? sheetIn(whiten(img, 2))
}
/** Evens out the colour of the light, and softens the grain of a dim photo. */
export function whiten({ data, width: w, height: h }: Pixels, soft: number): Pixels {
  const n = w * h,
    ch = [0, 1, 2].map(k => {
      const a = new Float32Array(n)
      for (let i = 0; i < n; i++) a[i] = data[i * 4 + k]
      return blur(a, w, h, soft)
    })
  const light = Float32Array.from({ length: n }, (_, i) => ch[0][i] + ch[1][i] + ch[2][i]),
    cut = light.slice().sort()[Math.floor(n * 0.985)],
    sum = [0, 0, 0]
  let m = 0
  for (let i = 0; i < n; i++)
    if (light[i] >= cut) {
      sum[0] += ch[0][i]
      sum[1] += ch[1][i]
      sum[2] += ch[2][i]
      m++
    }
  const gain = sum.map(v => 242 / Math.max(20, v / m)),
    out = new Uint8ClampedArray(n * 4)
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) out[i * 4 + k] = ch[k][i] * gain[k]
    out[i * 4 + 3] = 255
  }
  return { data: out, width: w, height: h }
}
function sheetIn(img: Pixels): Quad | null {
  const { width: w, height: h } = img,
    n = w * h,
    lab = toLab(img),
    L = Float32Array.from({ length: n }, (_, i) => lab[i * 3]).sort(),
    top = L[Math.floor(n * 0.995)]
  let best: Quad | null = null,
    score = 0.9
  for (const drop of [10, 16, 24]) {
    const pale = (i: number) =>
        lab[i * 3] > Math.max(55, top - drop) && Math.hypot(lab[i * 3 + 1], lab[i * 3 + 2]) < 14,
      done = new Uint8Array(n)
    for (let i = 0; i < n; i++) {
      if (done[i] || !pale(i)) continue
      const { q } = flood(j => !done[j] && pale(j), w, h, [i])
      for (const j of q) done[j] = 1
      if (q.length < n * 0.0015 || q.length > n * 0.3) continue
      const m = new Uint8Array(n)
      for (const j of q) m[j] = 1
      const edge = edgeOf(m, w, h)
      let c = hull(edge)
      while (c.length > 4) {
        let k = 0,
          loss = Infinity
        c.forEach((v, j) => {
          const l = polyArea([c[(j + c.length - 1) % c.length], v, c[(j + 1) % c.length]])
          if (l < loss) {
            loss = l
            k = j
          }
        })
        c = c.filter((_, j) => j !== k)
      }
      if (c.length < 4 || c.some(([x, y]) => x < 2 || y < 2 || x > w - 2 || y > h - 2)) continue
      const whole = flood(j => !m[j], w, h, rim(w, h)).q.length,
        full = (n - whole) / polyArea(c),
        ratio = (dist(c[0], c[1]) + dist(c[2], c[3])) / (dist(c[1], c[2]) + dist(c[3], c[0])),
        long = Math.max(ratio, 1 / ratio)
      if (long < 1.05 || long > 2.4) continue
      const s = Math.min(full, 1.02) - Math.abs(Math.log(long / 1.414)) * 0.12
      if (s <= score) continue
      const sides = c.map((a, j) => {
        const b = c[(j + 1) % 4],
          l = dist(a, b)
        return line(
          edge.filter(([x, y]) => {
            const t = ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / (l * l)
            return (
              t > 0.12 &&
              t < 0.88 &&
              Math.abs((b[1] - a[1]) * (x - a[0]) - (b[0] - a[0]) * (y - a[1])) / l < Math.max(2.5, l * 0.03)
            )
          }),
        )
      })
      const q4 = sides.map((s2, j) => {
        const s1 = sides[(j + 3) % 4],
          k = s1.dx * s2.dy - s1.dy * s2.dx,
          t = ((s2.mx - s1.mx) * s2.dy - (s2.my - s1.my) * s2.dx) / k
        return [s1.mx + t * s1.dx, s1.my + t * s1.dy] as Pt
      }) as Quad
      if (q4.some((v, j) => !Number.isFinite(v[0]) || dist(v, c[j]) > 12)) continue
      score = s
      best = longSideFirst(q4)
    }
  }
  return best
}

/**
 * Sharpens a rough sheet outline. Along each side it looks across the edge at many places, finds where
 * the brightness changes, and fits a line through those. Small corner errors matter: they grow across the cloth.
 */
export function refineSheet(img: Pixels, rough: Quad, reach = 4): Quad {
  const { data, width: w, height: h } = img
  const light = (x: number, y: number) => {
    const u = Math.max(0, Math.min(w - 1.001, x - 0.5)),
      v = Math.max(0, Math.min(h - 1.001, y - 0.5)),
      i = Math.floor(u),
      j = Math.floor(v),
      f = u - i,
      g = v - j
    const at = (a: number, b: number) => {
      const k = (b * w + a) * 4
      return data[k] * 0.3 + data[k + 1] * 0.4 + data[k + 2] * 0.3
    }
    return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g
  }
  let q = rough
  for (const r of [reach, reach * 0.6]) {
    const sides = q.map((a, n) => {
      const b = q[(n + 1) % 4],
        l = dist(a, b) || 1,
        nx = (b[1] - a[1]) / l,
        ny = -(b[0] - a[0]) / l,
        m = Math.max(12, Math.min(90, Math.floor(l / 2)))
      let hits: Pt[] = []
      for (let k = 0; k < m; k++) {
        const t = 0.07 + (0.86 * (k + 0.5)) / m,
          x = a[0] + (b[0] - a[0]) * t,
          y = a[1] + (b[1] - a[1]) * t,
          step = 0.25,
          c = Math.ceil(r / step)
        const slope: number[] = []
        for (let s = -c; s <= c; s++) {
          const d = s * step
          slope.push(
            Math.abs(light(x + nx * (d + 0.75), y + ny * (d + 0.75)) - light(x + nx * (d - 0.75), y + ny * (d - 0.75))),
          )
        }
        const top = Math.max(...slope),
          at = slope.indexOf(top)
        if (top < 12) continue
        let s0 = 0,
          s1 = 0
        for (let s = Math.max(0, at - 5); s <= Math.min(slope.length - 1, at + 5); s++) {
          s0 += slope[s] ** 2
          s1 += slope[s] ** 2 * s
        }
        const d = (s1 / s0 - c) * step
        hits.push([x + nx * d, y + ny * d])
      }
      if (hits.length < 8) return line([a, b])
      for (const keep of [0.7, 0.8]) {
        const f = line(hits),
          off = hits.map(([x, y]) => Math.abs(f.dy * (x - f.mx) - f.dx * (y - f.my))),
          lim = [...off].sort((u, v) => u - v)[Math.floor(off.length * keep)] + 0.05
        hits = hits.filter((_, i) => off[i] <= lim)
      }
      return line(hits)
    })
    const next = sides.map((s2, j) => {
      const s1 = sides[(j + 3) % 4],
        k = s1.dx * s2.dy - s1.dy * s2.dx,
        t = ((s2.mx - s1.mx) * s2.dy - (s2.my - s1.my) * s2.dx) / k
      return [s1.mx + t * s1.dx, s1.my + t * s1.dy] as Pt
    }) as Quad
    if (next.some((p, j) => !Number.isFinite(p[0] + p[1]) || dist(p, rough[j]) > reach * 2.5)) return q
    q = next
  }
  return q
}

/** True when an outline runs along the very edge of the photo, so part of the cloth is missing. */
export const runsOff = (p: Pt[], w: number, h: number) => {
  const m = Math.max(3, Math.min(w, h) * 0.008)
  return p.filter(([x, y]) => x < m || y < m || x > w - m || y > h - m).length > 1
}
