// Where a piece's name can be written on it.
import { Pt, bounds, inside } from './geometry'

export type Label = { lines: string[]; upright: boolean; w: number; h: number }
/** The name on one line, on two, or running up the piece. null when it can't be written `size` high. */
export function labelFor(name: string, world: Pt[], mid: Pt, size: number): Label | null {
  const b = bounds(world),
    wide = (s: string) => s.length * 0.56 * size,
    clear = (w: number, h: number) =>
      [-1, 0, 1].every(i => [-1, 1].every(j => inside([mid[0] + (i * w) / 2, mid[1] + (j * h) / 2], world)))
  const one = { lines: [name], upright: false, w: wide(name), h: size }
  if (b.x1 - b.x0 > one.w && b.y1 - b.y0 > size * 1.5 && clear(one.w * 0.9, size * 0.7)) return one
  const words = name.split(' ')
  if (words.length > 1) {
    const cut = Math.ceil(words.length / 2),
      lines = [words.slice(0, cut).join(' '), words.slice(cut).join(' ')],
      w = Math.max(...lines.map(wide)),
      h = size * 2.1
    if (clear(w, h)) return { lines, upright: false, w, h }
  }
  return clear(size, one.w) ? { ...one, upright: true } : null
}
