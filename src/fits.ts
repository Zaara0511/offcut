// Works out what fits a cloth. Shared by the worker and, where workers don't run, the page.
import { Cloth, Order, Piece } from './data'
import { garment } from './garments'
import { Shape } from './layout'
import { idea, tryOrder } from './recommend'

/** `order` tries exactly that; `garment` looks for the biggest standard size that fits. */
export type Job = { key: string; order?: Order; garment?: string; orders: Order[]; fixed: Shape[] }
export type Answer = { whole: boolean; pieces: Piece[]; missing: Piece[]; order: Order }
export function answer(j: Job, cloth: Cloth): Answer | null {
  if (j.order) {
    const r = tryOrder(j.order, cloth, j.orders, j.fixed)
    return r && { whole: !r.missing.length, pieces: r.pieces, missing: r.missing, order: j.order }
  }
  return idea(garment(j.garment!), cloth, j.orders, j.fixed)
}
