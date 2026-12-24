import { describe, expect, it } from 'vitest'
import { Order, SCRAPS, WIDTHS, piecesFor, rollOf } from './data'
import { GARMENTS, Measures, draft, sizeOf } from './garments'
import { Pt, area, bounds, grow, innerPoint, inside, overlaps, place } from './geometry'
import { ideas } from './recommend'
import { arrange, check, nudge, shapes, toBuy } from './layout'

const sq: Pt[] = [
  [-5, -5],
  [5, -5],
  [5, 5],
  [-5, 5],
]
const at = (x: number, y = 0, rot = 0) => place(sq, { x, y, rot, flip: false })
const order = (id: string, size?: string, m?: Measures): Order => {
  const g = GARMENTS.find(q => q.id === id)!
  return { id: 'o' + id, garment: id, size: size ?? g.start, who: '', m: m ?? sizeOf(g, size ?? g.start) }
}
const lay = (o: Order, cloth = rollOf(44)) => {
  const p = arrange(piecesFor(o), [o], cloth)
  return { p, s: shapes(p, [o]), cloth }
}

describe('geometry', () => {
  it('measures area, and keeps it after rotating', () => {
    expect(area(sq)).toBe(100)
    expect(area(at(3, 4, 37))).toBeCloseTo(100)
  })
  it('lets pieces touch, but spots copies and shifts along an edge', () => {
    expect(overlaps(at(0), at(10))).toBe(false)
    expect(overlaps(at(0), at(0))).toBe(true)
    expect(overlaps(at(0), at(7))).toBe(true)
  })
  it('adds an even seam allowance whichever way the outline runs', () => {
    expect(area(grow(sq, 1))).toBeCloseTo(144)
    expect(area(grow([...sq].reverse(), 1))).toBeCloseTo(144)
  })
})
describe('every garment', () => {
  for (const g of GARMENTS) {
    it(`${g.group} ${g.name}: each size drafts cleanly and gets bigger`, () => {
      const areas = Object.keys(g.sizes).map(s => {
        const parts = draft(g.id, sizeOf(g, s))
        for (const p of parts) {
          expect(p.poly.flat().every(Number.isFinite)).toBe(true)
          expect(p.area).toBeGreaterThan(area(p.stitch))
          expect(inside(innerPoint(p.poly), p.poly)).toBe(true)
        }
        return parts.reduce((t, p) => t + p.area * p.qty, 0)
      })
      for (let i = 1; i < areas.length; i++) expect(areas[i]).toBeGreaterThan(areas[i - 1])
    })
    it(`${g.group} ${g.name}: whole set fits new cloth in every size and width`, () => {
      for (const size of Object.keys(g.sizes))
        for (const w of WIDTHS) {
          const { p, s, cloth } = lay(order(g.id, size), rollOf(w))
          expect(p.every(q => q.on)).toBe(true)
          for (const q of s) expect(check(q.o, q.piece.id, cloth, s)).toBe('ok')
        }
    }, 20000)
    it(`${g.group} ${g.name}: extreme sizes still draft`, () => {
      for (const k of [2, 3] as const)
        for (const p of draft(g.id, Object.fromEntries(g.fields.map(f => [f[0], f[k]]))))
          expect(p.area).toBeGreaterThan(1)
    })
  }
  it('makes mirrored pairs', () =>
    expect(
      piecesFor(order('shirt'))
        .filter(p => p.part === 'sleeve')
        .map(p => p.flip),
    ).toEqual([false, true]))
  it('asks for a believable length of cloth', () => {
    const t = Object.fromEntries(
      GARMENTS.map(g => {
        const r = WIDTHS.map(w => {
          const l = lay(order(g.id), rollOf(w))
          return toBuy(l.s, l.cloth)
        })
        return [g.group + ' ' + g.name, r]
      }),
    )
    for (const [name, r] of Object.entries(t)) expect([name, r[0] >= r[2]]).toEqual([name, true]) // wider cloth never needs more length
    const l = lay(order('shirt'), rollOf(58))
    expect(toBuy(l.s, l.cloth)).toBeGreaterThan(1)
    expect(toBuy(l.s, l.cloth)).toBeLessThan(1.9)
  }, 20000)
})
describe('scraps', () => {
  it('fits a whole jhabla on the indigo scrap, and is honest that rose is too small', () => {
    expect(lay(order('jhabla'), SCRAPS[0]).p.every(q => q.on)).toBe(true)
    expect(lay(order('jhabla'), SCRAPS[1]).p.every(q => q.on)).toBe(false)
    for (const c of SCRAPS) {
      const { s } = lay(order('jhabla'), c)
      for (const q of s) expect(check(q.o, q.piece.id, c, s)).toBe('ok')
    }
  })
  it('admits when an adult shirt does not fit', () =>
    expect(lay(order('shirt'), SCRAPS[0]).p.some(q => !q.on)).toBe(true))
  it('nudges a near miss into place', () => {
    const o = order('pouch'),
      { p } = lay(o, SCRAPS[0]),
      off = { ...p[1], x: p[0].x + (bounds(shapes([p[0]], [o])[0].o).x1 - p[0].x) * 2 - 2, y: p[0].y, rot: p[0].rot },
      rest = shapes([p[0]], [o])
    const n = nudge(off, [o], SCRAPS[0], rest)
    expect(check(shapes([n], [o])[0].o, n.id, SCRAPS[0], rest)).toBe('ok')
  })
})

describe('suggestions', () => {
  for (const c of SCRAPS)
    it(`${c.name}: every "whole" suggestion really can be cut whole`, () => {
      const t0 = performance.now(),
        got = ideas(c, [], [])
      console.log(
        c.id,
        Math.round(performance.now() - t0),
        'ms',
        got.map(i => `${i.garment} ${i.size} ${i.whole ? 'WHOLE' : '-' + i.missing.length}`).join(', '),
      )
      expect(got.some(i => i.whole)).toBe(true)
      for (const i of got.filter(q => q.whole)) {
        const p = i.pieces,
          s = shapes(p, [i.order])
        expect(p.every(q => q.on)).toBe(true)
        for (const q of s) expect(check(q.o, q.piece.id, c, s)).toBe('ok')
      }
    }, 20000)
  it('suggests less once some of the cloth is used', () => {
    const { p, s } = lay(order('jhabla'), SCRAPS[0])
    expect(p.every(q => q.on)).toBe(true)
    const n = (l: ReturnType<typeof ideas>) => l.filter(i => i.whole).length
    expect(n(ideas(SCRAPS[0], [order('jhabla')], s))).toBeLessThan(n(ideas(SCRAPS[0], [], [])))
  })
})
