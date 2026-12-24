import { describe, expect, it } from 'vitest'
import { Cloth, Order, SCRAPS, oneWayOf, piecesFor, rollOf } from './data'
import { GARMENTS, garment, sizeOf } from './garments'
import { check, settleInto, shapes, toItem, wrongWayUp } from './layout'
import { Layout, search, simpleRows } from './nest'

const job = (list: [string, string?][], cloth: Cloth) => {
  const orders: Order[] = list.map(([g, size], i) => ({
      id: `o${i}`,
      garment: g,
      size: '',
      who: '',
      m: sizeOf(garment(g), size ?? garment(g).start),
    })),
    pieces = orders.flatMap(piecesFor)
  return { orders, pieces, items: pieces.map(p => toItem(p, orders)), cloth }
}
function run(j: ReturnType<typeof job>, tries: number) {
  let first: Layout | null = null,
    best!: Layout
  for (const s of search(j.cloth, j.items, [])) {
    first ??= s.best
    best = s.best
    if (s.tries >= tries) break
  }
  return { first: first!, best }
}
function sound(j: ReturnType<typeof job>, l: Layout) {
  const p = settleInto(j.pieces, l.spots),
    s = shapes(p, j.orders)
  for (const q of s) expect(check(q.o, q.piece.id, j.cloth, s)).toBe('ok')
  return p
}

describe('layout search', () => {
  it('beats simple rows on every garment, and never breaks a rule', () => {
    const rows: string[] = []
    let a = 0,
      b = 0,
      c = 0
    for (const list of [
      ...GARMENTS.filter(g => g.group !== 'Bags').map(g => [[g.id]] as [string][]),
      [['shirt'], ['trousers']],
      [['kurti'], ['salwar']],
      [['frock'], ['blouse'], ['jhabla']],
    ] as [string][][]) {
      const j = job(list, rollOf(44)),
        t = performance.now(),
        { first, best } = run(j, 150),
        ms = performance.now() - t,
        simple = simpleRows(j.items, 44 * 2.54)
      sound(j, best)
      expect(best.placed).toBe(j.items.length)
      expect(best.reach).toBeLessThanOrEqual(first.reach + 0.01)
      expect(best.reach).toBeLessThan(simple + 0.01)
      a += simple
      b += first.reach
      c += best.reach
      rows.push(
        `${list.flat().join('+').padEnd(20)} rows ${simple.toFixed(0).padStart(4)}  quick ${first.reach.toFixed(0).padStart(4)}  search ${best.reach.toFixed(0).padStart(4)}  saves ${((1 - best.reach / simple) * 100).toFixed(0).padStart(3)}%  ${(ms / 150).toFixed(0)} ms/try`,
      )
    }
    console.log(
      rows.join('\n') +
        `\nTOTAL rows ${a.toFixed(0)}, quick ${b.toFixed(0)}, search ${c.toFixed(0)}: saves ${((1 - c / a) * 100).toFixed(1)}% on rows, ${((1 - c / b) * 100).toFixed(1)}% on quick`,
    )
    expect(c / a).toBeLessThan(0.9)
  }, 240000)
  it('keeps a one-way print the right way up', () => {
    const c = oneWayOf(rollOf(44), true),
      j = job([['shirt']], c),
      p = sound(j, run(j, 30).best)
    expect(p.every(q => q.on && !wrongWayUp(q, c))).toBe(true)
  }, 30000)
  it('works around scraps, holes and stains', () => {
    for (const c of SCRAPS)
      for (const g of ['tote', 'jhabla', 'blouse']) {
        const j = job([[g, Object.keys(garment(g).sizes)[0]]], c),
          { first, best } = run(j, 120)
        sound(j, best)
        expect(best.placed).toBeGreaterThanOrEqual(first.placed)
        console.log(c.id, g, first.placed, '->', best.placed, 'of', j.items.length)
      }
  }, 60000)
})
