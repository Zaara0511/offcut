// Which garments on a cloth are ready to cut.
import { Board, Cloth, Order, Piece } from './data'
import { check, shapes } from './layout'

/** The garments whose every piece is on the cloth and can be cut where it lies. */
export function wholeIds(orders: Order[], pieces: Piece[], cloth: Cloth): Set<string> {
  const laid = shapes(pieces, orders),
    ok = new Set(laid.filter(s => check(s.o, s.piece.id, cloth, laid) === 'ok').map(s => s.piece.id))
  return new Set(orders.filter(o => pieces.every(p => p.order !== o.id || ok.has(p.id))).map(o => o.id))
}
/** The same board with only some of its garments. */
export const only = (b: Board, ids: Set<string>): Board => ({
  ...b,
  orders: b.orders.filter(o => ids.has(o.id)),
  pieces: b.pieces.filter(p => ids.has(p.order)),
})
