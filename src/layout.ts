import { Cloth, Order, Piece, ROLL_MAX, partOf } from './data'
import { Pt, bounds, contains, hitsCircle, overlaps, place } from './geometry'
import { Item, Spot, nester } from './nest'

export type Status = 'ok' | 'off' | 'overlap' | 'flaw'
export type Shape = { piece: Piece; o: Pt[] }
export const outline = (p: Piece, orders: Order[]) => place(partOf(p, orders).poly, p)
export const shapes = (pieces: Piece[], orders: Order[]): Shape[] =>
  pieces.filter(p => p.on).map(piece => ({ piece, o: outline(piece, orders) }))

/** Says whether one piece can be cut where it lies. */
export function check(o: Pt[], id: string, cloth: Cloth, others: Shape[]): Status {
  if (!contains(cloth.poly, o) || cloth.gaps?.some(p => overlaps(o, p))) return 'off'
  if (cloth.flaws.some(f => hitsCircle(o, f.at, f.r))) return 'flaw'
  return others.some(q => q.piece.id !== id && overlaps(o, q.o)) ? 'overlap' : 'ok'
}

/** If a piece is dropped nearly right, find the closest legal spot within 5 cm. */
export function nudge(p: Piece, orders: Order[], cloth: Cloth, others: Shape[]): Piece {
  const ok = (q: Piece) => check(outline(q, orders), q.id, cloth, others) === 'ok'
  if (ok(p)) return p
  for (let r = 0.5; r <= 5; r += 0.5)
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2,
        q = { ...p, x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r }
      if (ok(q)) return q
    }
  return p
}
const off = (p: Piece, cloth: Cloth) => (((p.rot - cloth.grain) % 360) + 360) % 360
export const onGrain = (p: Piece, cloth: Cloth, anyWay: boolean) => anyWay || off(p, cloth) % 180 === 0
/** On a one-way print, every piece must face the same way as the print. */
export const wrongWayUp = (p: Piece, cloth: Cloth) => !!cloth.oneWay && off(p, cloth) !== 0

// ---------- Automatic layout ----------
export const toItem = (p: Piece, orders: Order[]): Item => {
  const part = partOf(p, orders)
  return { id: p.id, poly: part.poly, flip: p.flip, free: part.anyWay }
}
/** Puts engine results back onto the pieces. Anything without room comes back with on: false. */
export const settleInto = (pieces: Piece[], spots: Spot[]): Piece[] =>
  pieces.map(p => {
    const s = spots.find(q => q.id === p.id)
    return s ? { ...p, on: s.on, ...(s.on ? { x: s.x, y: s.y, rot: s.rot } : {}) } : p
  })
/** The quick layout, for instant feedback while sizes change. */
export const arrange = (todo: Piece[], orders: Order[], cloth: Cloth, fixed: Shape[] = []): Piece[] =>
  todo.length
    ? settleInto(
        todo,
        nester(
          cloth,
          todo.map(p => toItem(p, orders)),
          fixed.map(f => f.o),
        ).quick().layout.spots,
      )
    : []
/** How far along the cloth the pieces reach, in cm. */
export const extent = (s: Shape[], cloth: Cloth) =>
  s.reduce((m, q) => Math.max(m, cloth.roll ? bounds(q.o).x1 : bounds(q.o).y1), 0)
/** Metres to buy, rounded up to the next 5 cm. */
export const toBuy = (s: Shape[], cloth: Cloth) => Math.min(ROLL_MAX, Math.ceil(extent(s, cloth) / 5) * 5) / 100
