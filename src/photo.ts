// Browser-side photo handling: loading, shrinking, flattening, and talking to the worker.
import { Pt, bounds } from './geometry'
import { Hints, Pixels, Quad, Warp, findSheet, refineSheet, trace, warp } from './vision'
import VisionWorker from './vision.worker?worker&inline'

export type Photo = { url: string; w: number; h: number; full: Pixels }
export async function openPhoto(src: Blob | string): Promise<Photo> {
  const url = typeof src === 'string' ? src : URL.createObjectURL(src),
    im = new Image()
  im.src = url
  try {
    await im.decode()
  } catch {
    throw new Error(
      'This picture could not be opened. Use a JPG or PNG. For an iPhone HEIC photo, take a screenshot of it first.',
    )
  }
  const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)),
    w = Math.round(im.naturalWidth * k),
    h = Math.round(im.naturalHeight * k)
  if (Math.min(w, h) < 200) throw new Error('This picture is too small to measure from.')
  const x = canvas(w, h)
  x.drawImage(im, 0, 0, w, h)
  if (typeof src !== 'string') URL.revokeObjectURL(url)
  return { url: x.canvas.toDataURL('image/jpeg', 0.86), w, h, full: x.getImageData(0, 0, w, h) }
}
const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d', { willReadFrequently: true })!
}

/** Averages pixels down to a longest side of `max`. */
function shrink({ data, width, height }: Pixels, max: number) {
  const k = Math.max(1, Math.max(width, height) / max),
    w = Math.floor(width / k),
    h = Math.floor(height / k),
    out = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x * k),
        x1 = Math.max(x0 + 1, Math.floor((x + 1) * k)),
        y0 = Math.floor(y * k),
        y1 = Math.max(y0 + 1, Math.floor((y + 1) * k))
      let r = 0,
        g = 0,
        b = 0,
        n = 0
      for (let j = y0; j < y1; j++)
        for (let i = x0; i < x1; i++) {
          const p = (j * width + i) * 4
          r += data[p]
          g += data[p + 1]
          b += data[p + 2]
          n++
        }
      const o = (y * w + x) * 4
      out[o] = r / n
      out[o + 1] = g / n
      out[o + 2] = b / n
      out[o + 3] = 255
    }
  return { img: { data: out, width: w, height: h }, k }
}

let worker: Worker | null | undefined,
  count = 0
function run(img: Pixels, hints?: Hints): Promise<Pt[] | null> {
  if (worker === undefined) {
    try {
      worker = new VisionWorker()
    } catch {
      worker = null
    }
  }
  const here = () =>
    new Promise<Pt[] | null>(ok =>
      setTimeout(() => {
        try {
          ok(hints ? trace(img, hints) : findSheet(img))
        } catch {
          ok(null)
        }
      }, 60),
    )
  if (!worker) return here()
  const w = worker,
    id = ++count
  return new Promise(ok => {
    const done = () => {
      w.removeEventListener('message', hear)
      w.removeEventListener('error', fail)
    }
    const hear = (e: MessageEvent) => {
      if (e.data.id === id) {
        done()
        ok(e.data.out)
      }
    }
    // If this browser won't run the worker, do the job on the page instead.
    const fail = () => {
      done()
      worker = null
      here().then(ok)
    }
    w.addEventListener('message', hear)
    w.addEventListener('error', fail)
    w.postMessage({ id, img, hints })
  })
}
export async function locateSheet(p: Photo): Promise<Quad | null> {
  const { img, k } = shrink(p.full, 720),
    q = await run(img)
  return q ? refineSheet(p.full, q.map(([x, y]): Pt => [x * k, y * k]) as Quad, Math.max(4, k * 2.5)) : null
}
export async function traceCloth(p: Photo, h: Hints): Promise<Pt[] | null> {
  const { img, k } = shrink(p.full, 600),
    s = (a: Pt[]) => a.map(([x, y]): Pt => [x / k, y / k])
  return (
    (await run(img, { cloth: s(h.cloth), table: s(h.table), ignore: h.ignore && s(h.ignore) }))?.map(([x, y]): Pt => [
      x * k,
      y * k,
    ]) ?? null
  )
}

/** Flattens the part of the photo under `edge`. toPhoto carries centimetres back to photo pixels. */
export function flatten(p: Photo, edge: Pt[], toPhoto: (c: Pt) => Pt, longest = 620) {
  const b = bounds(edge),
    pad = 0.6,
    x0 = b.x0 - pad,
    y0 = b.y0 - pad,
    cw = b.x1 - b.x0 + pad * 2,
    ch = b.y1 - b.y0 + pad * 2,
    s = longest / Math.max(cw, ch),
    w = Math.round(cw * s),
    h = Math.round(ch * s),
    { data, width, height } = p.full
  const x = canvas(w, h),
    out = x.createImageData(w, h)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const [u, v] = toPhoto([x0 + (i + 0.5) / s, y0 + (j + 0.5) / s]),
        a = Math.max(0, Math.min(width - 2, Math.floor(u - 0.5))),
        c = Math.max(0, Math.min(height - 2, Math.floor(v - 0.5))),
        f = Math.max(0, Math.min(1, u - 0.5 - a)),
        g = Math.max(0, Math.min(1, v - 0.5 - c)),
        o = (j * w + i) * 4,
        q = (c * width + a) * 4,
        r = q + width * 4
      for (let n = 0; n < 3; n++)
        out.data[o + n] =
          (data[q + n] * (1 - f) + data[q + 4 + n] * f) * (1 - g) + (data[r + n] * (1 - f) + data[r + 4 + n] * f) * g
      out.data[o + 3] = 255
    }
  x.putImageData(out, 0, 0)
  return { img: x.canvas.toDataURL('image/jpeg', 0.78), box: { x: x0, y: y0, w: cw, h: ch } }
}
/** Cuts a smaller rectangle out of a saved cloth picture. Both boxes are in centimetres. */
export async function crop(
  img: string,
  from: { x: number; y: number; w: number; h: number },
  to: { x: number; y: number; w: number; h: number },
) {
  const im = new Image()
  im.src = img
  await im.decode()
  const sx = im.width / from.w,
    sy = im.height / from.h,
    x = canvas(Math.max(1, Math.round(to.w * sx)), Math.max(1, Math.round(to.h * sy)))
  x.drawImage(
    im,
    (to.x - from.x) * sx,
    (to.y - from.y) * sy,
    to.w * sx,
    to.h * sy,
    0,
    0,
    x.canvas.width,
    x.canvas.height,
  )
  return x.canvas.toDataURL('image/jpeg', 0.82)
}
export const mapper = (h: Warp) => (p: Pt) => warp(h, p)
