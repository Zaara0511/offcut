import { describe, expect, it } from 'vitest'
import { Order, SCRAPS, piecesFor, rollOf } from './data'
import { garment, sizeOf } from './garments'
import { area, bounds, overlaps } from './geometry'
import { arrange, check, shapes, toBuy } from './layout'
import { KEEP, leftovers, settle } from './leftovers'
import { COLOURS, MyScrap, nameColour, tidy, toCloth } from './library'
import { tryOrder } from './recommend'
import { upgrade } from './store'

const order = (g: string, size = garment(g).start): Order => ({
  id: `o-${g}`,
  garment: g,
  size,
  who: '',
  m: sizeOf(garment(g), size),
})
const cutOn = (g: string, c = SCRAPS[0]) => {
  const o = order(g),
    p = arrange(piecesFor(o), [o], c)
  return { o, s: shapes(p, [o]) }
}
const asScrap = (l: ReturnType<typeof settle>): MyScrap => ({
  id: 'x',
  name: 'left',
  edge: l.edge,
  gaps: l.gaps,
  flaws: [],
  fabric: 'print',
})

describe('leftovers', () => {
  it('keeps usable cloth only, never overlapping what was cut', () => {
    for (const g of ['jhabla', 'pouch', 'tote'])
      for (const c of SCRAPS) {
        const { s } = cutOn(g, c),
          l = leftovers(
            c,
            s.map(q => q.o),
          ),
          cut = s.reduce((t, q) => t + area(q.o), 0),
          left = l.reduce((t, q) => t + area(q.edge) - q.gaps.reduce((a, p) => a + area(p), 0), 0)
        expect(left + cut).toBeLessThan(area(c.poly) * 1.03)
        for (const q of l) {
          expect(area(q.edge)).toBeGreaterThan(KEEP)
          const u = toCloth(asScrap(settle(q, false, 0)))
          expect(u.area).toBeGreaterThan(50)
        }
      }
  })
  it('a leftover can be cut again without touching the old holes', () => {
    const { s } = cutOn('pouch'),
      l = leftovers(
        SCRAPS[0],
        s.map(q => q.o),
      ),
      big = toCloth(asScrap(settle(l[0], false))),
      r = tryOrder(order('jhabla', '0-3 mo'), big, [], [])
    expect(r).not.toBeNull()
    expect(r!.missing).toHaveLength(0)
    const o = order('jhabla', '0-3 mo'),
      sh = shapes(r!.pieces, [o])
    for (const q of sh) {
      expect(check(q.o, q.piece.id, big, sh)).toBe('ok')
      for (const g of big.gaps ?? []) expect(overlaps(q.o, g)).toBe(false)
    }
  })
  it('remembers a hole cut from the middle', () => {
    const c = SCRAPS[0],
      hole = [
        [40, 30],
        [55, 30],
        [55, 42],
        [40, 42],
      ] as [number, number][],
      l = leftovers(c, [hole])
    expect(l).toHaveLength(1)
    expect(l[0].gaps).toHaveLength(1)
    expect(toCloth(asScrap(settle(l[0], false))).area).toBeLessThan(area(l[0].edge) - 170)
  })
  it('turns roll leftovers so the threads run up and down', () => {
    const c = rollOf(44),
      { s } = cutOn('kurti', c),
      l = leftovers(
        c,
        s.map(q => q.o),
        toBuy(s, c) * 100,
      )
    expect(l.length).toBeGreaterThan(0)
    const a = bounds(l[0].edge),
      b = bounds(settle(l[0], true).edge)
    expect(b.x1 - b.x0).toBeCloseTo(a.y1 - a.y0)
    expect(b.y1 - b.y0).toBeCloseTo(a.x1 - a.x0)
  })
})
describe('library', () => {
  it('names colours sensibly', () => {
    for (const [n, hex] of Object.entries(COLOURS)) {
      const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
      expect(nameColour([c])).toBe(n)
    }
  })
  it('refuses broken or hostile backups', () => {
    expect(tidy('x').scraps).toEqual([])
    const e = [
        [0, 0],
        [9, 0],
        [9, 9],
      ],
      ok = { id: 'a1', name: 'A', edge: e, flaws: [], fabric: 'print' }
    const t = tidy({
      scraps: [
        ok,
        { ...ok, id: '"><script>' },
        { ...ok, id: 'b', fabric: 'url(http://x)' },
        { ...ok, id: 'c', fabric: undefined, img: 'https://x/y.png', box: {} },
        { ...ok, id: 'd', edge: [[0, 'z']] },
        null,
      ],
      patterns: [{ id: 'shirt', parts: [{}] }],
      hidden: ['nope', 'rose'],
    })
    expect(t.scraps.map(s => s.id)).toEqual(['a1'])
    expect(t.patterns).toEqual([])
    expect(t.hidden).toEqual(['rose'])
  })
})

it('brings an older saved table up to date', () => {
  const o = order('jhabla')
  const pieces = piecesFor(o).slice(0, 2)
  pieces[0] = { ...pieces[0], on: true, x: 40, y: 40 }
  const board = { orders: [o], pieces: [...pieces, { ...pieces[1], id: 'gone', part: 'collar' }], width: 44 }
  const now = upgrade({ cloth: 'indigo', boards: { indigo: board } }).boards.indigo.pieces
  expect(now.map(p => p.id)).toEqual(piecesFor(o).map(p => p.id))
  expect(now[0]).toMatchObject({ on: true, x: 40 })
  expect(now[2].on).toBe(false)
})
