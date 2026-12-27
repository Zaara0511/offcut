import { useEffect, useReducer, useState } from 'react'
import { Board, Cloth, Order, SCRAPS, newId, oneWayOf, partsOf, piecesFor, rollOf } from './data'
import { Measures, allGarments, garment, sizeOf } from './garments'
import { firstCloths } from './library'

type Doc = { cloth: string; boards: Record<string, Board> }
export type State = { past: Doc[]; now: Doc; future: Doc[] }
type Action =
  | { type: 'board'; board: Board; cloth?: string }
  /** Changes several cloths at once, such as moving a garment between them, as one step to undo. */
  | { type: 'boards'; boards: Record<string, Board>; cloth: string }
  | { type: 'cloth'; id: string }
  | { type: 'forget'; id: string; next: string }
  | { type: 'undo' }
  | { type: 'redo' }
const KEY = 'offcut-table-v2',
  BOOK = 'offcut-customers-v1'
const ids = () => [...firstCloths().map(s => s.id), 'roll']
export const empty = (): Board => ({ orders: [], pieces: [], width: 44 })

export const makeOrder = (id: string, size: string = garment(id).start): Order => ({
  id: newId(),
  garment: id,
  size,
  who: '',
  m: sizeOf(garment(id), size),
})

export function reduce(s: State, a: Action): State {
  if (a.type === 'undo')
    return s.past.length
      ? { past: s.past.slice(0, -1), now: s.past[s.past.length - 1], future: [s.now, ...s.future] }
      : s
  if (a.type === 'redo')
    return s.future.length ? { past: [...s.past, s.now], now: s.future[0], future: s.future.slice(1) } : s
  // Looking at another cloth isn't an edit, so it isn't an undo step.
  if (a.type === 'cloth')
    return { past: [], now: { cloth: a.id, boards: { [a.id]: empty(), ...s.now.boards } }, future: [] }
  if (a.type === 'forget') {
    const { [a.id]: _, ...boards } = s.now.boards
    return { past: [], now: { cloth: a.next, boards: { [a.next]: empty(), ...boards } }, future: [] }
  }
  const id = a.cloth ?? s.now.cloth,
    changed = a.type === 'boards' ? a.boards : { [id]: a.board }
  return {
    past: [...s.past, s.now].slice(-60),
    now: { cloth: id, boards: { ...s.now.boards, ...changed } },
    future: [],
  }
}

/** A new user starts with nothing chosen: sample cloths are offered, never opened for them. */
const fresh = (): Doc => ({ cloth: 'roll', boards: Object.fromEntries(ids().map(i => [i, empty()])) })
function sound(d: Doc) {
  const IDS = ids()
  return (
    IDS.includes(d.cloth) &&
    IDS.every(i => {
      const b = d.boards[i]
      return (
        [36, 44, 58].includes(b.width) &&
        b.orders.every(o => {
          const g = allGarments().find(q => q.id === o.garment)
          return g && g.fields.every(f => Number.isFinite(o.m[f[0]]))
        }) &&
        b.pieces.every(p => {
          const o = b.orders.find(q => q.id === p.order)
          return o && partsOf(o).some(q => q.key === p.part) && [p.x, p.y, p.rot].every(Number.isFinite)
        })
      )
    })
  )
}
/** Patterns improve between versions. Gives each saved order exactly the pieces its garment has today. */
export function upgrade(d: Doc): Doc {
  const boards = Object.fromEntries(
    Object.entries(d.boards).map(([id, b]) => {
      const kept = new Map(b.pieces.map(p => [p.id, p]))
      const pieces = b.orders.flatMap(o =>
        piecesFor(o).map(p => {
          const old = kept.get(p.id)
          // A piece that is new, or now cut the other way round, waits beside the cloth to be placed.
          return old && old.part === p.part && (p.flip === old.flip || old.on) ? old : p
        }),
      )
      return [id, { ...b, pieces }]
    }),
  )
  return { ...d, boards }
}
function load(): State {
  let now: Doc | null = null
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? '') as Doc
    for (const i of ids()) d.boards[i] ??= empty()
    const fixed = upgrade(d)
    if (sound(fixed)) now = fixed
  } catch {
    /* first visit, or storage is blocked */
  }
  return { past: [], now: now ?? fresh(), future: [] }
}

export function useTable(cloths: Cloth[]) {
  const [s, send] = useReducer(reduce, null, load)
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(s.now))
    } catch {
      /* still works without saving */
    }
  }, [s.now])
  const board = s.now.boards[s.now.cloth] ?? empty(),
    cloth = oneWayOf(
      s.now.cloth === 'roll' ? rollOf(board.width) : (cloths.find(x => x.id === s.now.cloth) ?? SCRAPS[0]),
      board.oneWay,
    )
  return {
    cloth,
    board,
    boards: s.now.boards,
    roll: s.now.boards.roll,
    canUndo: s.past.length > 0,
    canRedo: s.future.length > 0,
    send,
  }
}

/** The tailor's measurement book: customer name, then garment, then sizes. Kept in this browser only. */
export type Book = Record<string, Record<string, Measures>>
export function useBook() {
  const [book, setBook] = useState<Book>(() => {
    try {
      const b = JSON.parse(localStorage.getItem(BOOK) ?? '{}')
      return b && typeof b === 'object' && !Array.isArray(b) ? b : {}
    } catch {
      return {}
    }
  })
  const write = (b: Book) => {
    setBook(b)
    try {
      localStorage.setItem(BOOK, JSON.stringify(b))
    } catch {
      /* kept until the page closes */
    }
  }
  return {
    book,
    write,
    keep: (who: string, g: string, m: Measures) => write({ ...book, [who]: { ...book[who], [g]: m } }),
    forget: (who: string) => {
      const { [who]: _, ...rest } = book
      write(rest)
    },
  }
}
