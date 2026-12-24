import { Cloth, Order, Piece, partOf, partsOf, piecesFor } from './data'
import { Garment, allGarments, sizeOf } from './garments'
import { Shape, arrange, settleInto, toItem } from './layout'
import { search } from './nest'

/** `pieces` is the layout that was found, so choosing an idea always gives what was promised. */
export type Idea = { garment: string; size: string; whole: boolean; missing: Piece[]; order: Order; pieces: Piece[] }

/** Tries to lay one order on the free part of a cloth, looking harder when it nearly fits. */
export function tryOrder(
  order: Order,
  cloth: Cloth,
  orders: Order[],
  fixed: Shape[],
  tries = 60,
): { pieces: Piece[]; missing: Piece[]; snug: number } | null {
  const free = cloth.area - fixed.reduce((t, s) => t + partOf(s.piece, orders).area, 0),
    need = partsOf(order).reduce((t, p) => t + p.area * p.qty, 0)
  // Pieces never tile perfectly, so a set needing more than the free cloth can be skipped at once.
  if (need > free) return null
  const all = [...orders, order]
  let pieces = arrange(piecesFor(order), all, cloth, fixed),
    missing = pieces.filter(p => !p.on)
  if (missing.length && missing.length <= 2) {
    for (const t of search(
      cloth,
      pieces.map(p => toItem(p, all)),
      fixed.map(f => f.o),
    ))
      if (t.best.placed === pieces.length || t.tries >= tries) {
        pieces = settleInto(pieces, t.best.spots)
        break
      }
    missing = pieces.filter(p => !p.on)
  }
  return { pieces, missing, snug: need / free }
}
/** The biggest standard size of one garment that can be cut whole from the free cloth, or else its nearest miss. */
export function idea(g: Garment, cloth: Cloth, orders: Order[], fixed: Shape[]): Idea | null {
  let near: Idea | null = null
  for (const size of Object.keys(g.sizes).reverse()) {
    const order: Order = { id: `idea-${g.id}-${size}`, garment: g.id, size, who: '', m: sizeOf(g, size) }
    const r = tryOrder(order, cloth, orders, fixed)
    if (!r) continue
    const { pieces, missing } = r,
      need = partsOf(order).reduce((t, p) => t + p.area * p.qty, 0)
    if (!missing.length) return { garment: g.id, size, whole: true, missing, order, pieces }
    // Sizes run downwards, so a later, smaller size replaces an earlier near miss.
    const lost = missing.reduce((t, p) => t + partOf(p, [order]).area, 0)
    if (missing.length <= 2 && lost < need * 0.5) near = { garment: g.id, size, whole: false, missing, order, pieces }
  }
  return near
}
export const ideas = (cloth: Cloth, orders: Order[], fixed: Shape[]) =>
  allGarments()
    .map(g => idea(g, cloth, orders, fixed))
    .filter(i => i !== null)
