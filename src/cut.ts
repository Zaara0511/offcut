// A cloth marked as cut whose leftover isn't saved yet. Remembered, so a reload can't lose it.
import { Board, Cloth } from './data'
import { wholeIds } from './jobs'
import { check, shapes } from './layout'

/** `also`: unfinished garments that were cut anyway. `pieces`: exactly what was cut. */
export type Cut = { cloth: string; also: string[]; pieces: string[] }
const KEY = 'offcut-cut-v1'
/** The pieces a cut takes: whole garments, and the good pieces of unfinished ones that were ticked. */
export function cutPieces(b: Board, cloth: Cloth, also: string[]): string[] {
  const laid = shapes(b.pieces, b.orders),
    whole = wholeIds(b.orders, b.pieces, cloth)
  return laid
    .filter(s => whole.has(s.piece.order) || also.includes(s.piece.order))
    .filter(s => check(s.o, s.piece.id, cloth, laid) === 'ok')
    .map(s => s.piece.id)
}
/** Accepts a remembered cut only if it is still exactly what this cloth shows. */
export function sameCut(d: unknown, b: Board, cloth: Cloth): Cut | null {
  const c = d as Partial<Cut> | null
  if (!c || c.cloth !== cloth.id || !Array.isArray(c.also) || !Array.isArray(c.pieces) || !c.pieces.length) return null
  const now = cutPieces(b, cloth, c.also)
  return now.length === c.pieces.length && now.every(id => c.pieces!.includes(id)) ? (c as Cut) : null
}
export function readCut(b: Board, cloth: Cloth): Cut | null {
  try {
    return sameCut(JSON.parse(localStorage.getItem(KEY) ?? 'null'), b, cloth)
  } catch {
    return null
  }
}
export function writeCut(c: Cut | null) {
  try {
    if (c) localStorage.setItem(KEY, JSON.stringify(c))
    else localStorage.removeItem(KEY)
  } catch {
    /* still works without saving */
  }
}
