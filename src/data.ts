import { Placed, Pt, area, pathToPoly } from './geometry'
import { Measures, Part, draft } from './garments'

/** One garment on order, with the measurements it is cut to. */
export type Order = { id: string; garment: string; m: Measures; size: string; who: string }
/** One piece of cloth to cut. `on` is false while it waits beside the table. */
export type Piece = Placed & { id: string; order: string; part: string; on: boolean }
export type Board = { orders: Order[]; pieces: Piece[]; width: number; oneWay?: boolean }
export type Cloth = {
  id: string
  name: string
  fabric: string
  poly: Pt[]
  area: number
  grain: 0 | 90
  roll: boolean
  oneWay?: boolean
  flaws: { at: Pt; r: number; kind: 'stain' | 'hole' }[]
  edge?: Pt[]
  gaps?: Pt[][]
  photo?: { img: string; x: number; y: number; w: number; h: number }
}

const K = 0.15 // artwork units to centimetres
const scrap = (
  id: string,
  name: string,
  fabric: string,
  d: string,
  kind: 'stain' | 'hole',
  at: Pt,
  r: number,
): Cloth => {
  const poly = pathToPoly(d, K)
  return {
    id,
    name,
    fabric,
    poly,
    area: area(poly),
    grain: 0,
    roll: false,
    flaws: [{ kind, at: [at[0] * K, at[1] * K], r: r * K }],
  }
}
export const SCRAPS: Cloth[] = [
  scrap(
    'indigo',
    'Indigo block print',
    'print',
    'M80 90L160 70L270 50L355 72L440 80L570 60L584 150L595 250L530 330L545 390L570 450L450 470L340 480L220 440L100 470L72 385L60 300L105 210Z',
    'stain',
    [517, 415],
    20,
  ),
  scrap(
    'rose',
    'Rose stripe',
    'stripe',
    'M110 60L300 85L470 50L600 95L575 215L490 240L505 330L595 400L540 490L370 455L230 485L65 440L95 330L50 220Z',
    'hole',
    [350, 270],
    22,
  ),
  scrap(
    'mustard',
    'Mustard check',
    'check',
    'M60 130L190 55L345 80L380 150L450 145L480 65L590 90L605 300L560 450L420 435L300 485L150 460L55 380L85 260Z',
    'stain',
    [500, 330],
    24,
  ),
]
export const ROLL_MAX = 700
export const WIDTHS = [36, 44, 58]
/** New cloth lies along the table, so its grain runs left to right. */
const rolls = new Map<number, Cloth>()
export const rollOf = (inches: number): Cloth => {
  const known = rolls.get(inches)
  if (known) return known
  const w = inches * 2.54,
    poly: Pt[] = [
      [0, 0],
      [ROLL_MAX, 0],
      [ROLL_MAX, w],
      [0, w],
    ]
  const roll: Cloth = {
    id: 'roll',
    name: 'New cloth',
    fabric: 'dot',
    poly,
    area: area(poly),
    grain: 90,
    roll: true,
    flaws: [],
  }
  rolls.set(inches, roll)
  return roll
}

const cache = new WeakMap<Measures, Part[]>()
export function partsOf(o: Order) {
  let p = cache.get(o.m)
  if (!p) cache.set(o.m, (p = draft(o.garment, o.m)))
  return p
}
export const partOf = (p: Piece, orders: Order[]) =>
  partsOf(orders.find(o => o.id === p.order)!).find(q => q.key === p.part)!
export const newId = () => Math.random().toString(36).slice(2, 9)
export const piecesFor = (o: Order): Piece[] =>
  partsOf(o).flatMap(p =>
    Array.from({ length: p.qty }, (_, i) => ({
      id: `${o.id}-${p.key}-${i}`,
      order: o.id,
      part: p.key,
      on: false,
      x: 0,
      y: 0,
      rot: 0,
      flip: p.mirror && i % 2 === 1,
    })),
  )

const facing = new WeakMap<Cloth, Cloth>()
/** The same cloth, marked as having a print with a right way up. */
export const oneWayOf = (c: Cloth, on?: boolean): Cloth => {
  if (!on) return c
  let v = facing.get(c)
  if (!v) facing.set(c, (v = { ...c, oneWay: true }))
  return v
}
