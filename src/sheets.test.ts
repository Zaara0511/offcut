import { writeFileSync, mkdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Order, SCRAPS, piecesFor, rollOf } from './data'
import { GARMENTS, garment, sizeOf } from './garments'
import { area, bounds } from './geometry'
import { arrange } from './layout'
import { TILE, makeBook, patternPdf, planPdf, planRows, unfolded, worldOf } from './sheets'

const order = (g: string, i = 0, size = garment(g).start): Order => ({
  id: `o${i}`,
  garment: g,
  size,
  who: '',
  m: sizeOf(garment(g), size),
})
const out = process.env.PDF_OUT
if (out) mkdirSync(out, { recursive: true })
describe('printing', () => {
  it('covers every piece of every garment with pages, and folding never costs paper', () => {
    const t: string[] = []
    for (const g of GARMENTS) {
      const o = order(g.id),
        a = makeBook([o], true),
        b = makeBook([o], false)
      t.push(`${g.group} ${g.name}: ${a.tiles.length} pages, ${b.tiles.length} unfolded`)
      expect(a.sheets.length).toBe(g.draft(o.m).length)
      for (const book of [a, b])
        for (const s of book.sheets)
          for (const [x, y] of worldOf(s))
            expect(
              book.tiles.some(
                q =>
                  x >= q.col * TILE.w - 0.11 &&
                  x <= (q.col + 1) * TILE.w + 0.11 &&
                  y >= q.row * TILE.h - 0.11 &&
                  y <= (q.row + 1) * TILE.h + 0.11,
              ),
            ).toBe(true)
      expect(a.tiles.length).toBeLessThanOrEqual(b.tiles.length)
    }
    console.log(t.join('\n'))
  }, 60000)
  it('halves are exactly half', () => {
    const o = order('kurti'),
      a = makeBook([o], true).sheets,
      b = makeBook([o], false).sheets
    a.forEach((s, i) => {
      if (s.fold) expect(area(s.poly) * 2).toBeCloseTo(area(b[i].poly), 0)
    })
    expect(a.some(s => s.fold)).toBe(true)
  })
  it('never draws a fold as a cutting or stitching line', () => {
    let n = 0
    for (const g of GARMENTS)
      for (const size of Object.keys(g.sizes))
        for (const s of makeBook([order(g.id, 0, size)], true).sheets)
          if (s.fold)
            for (const p of [s.poly, s.stitch]) {
              const l = unfolded(p, true)
              n++
              for (let i = 1; i < l.length; i++)
                expect(
                  Math.abs(l[i][0]) < 0.02 && Math.abs(l[i - 1][0]) < 0.02 && Math.abs(l[i][1] - l[i - 1][1]) > 0.05,
                ).toBe(false)
            }
    expect(n).toBeGreaterThan(50)
  }, 90000)
  it('measures the plan from the cloth edges', () => {
    const o = order('jhabla'),
      p = arrange(piecesFor(o), [o], SCRAPS[0]),
      r = planRows(p, [o], SCRAPS[0]),
      e = bounds(SCRAPS[0].poly)
    expect(r).toHaveLength(3)
    for (const q of r) {
      expect(q.x).toBeGreaterThanOrEqual(0)
      expect(q.x + q.w).toBeLessThanOrEqual(e.x1 - e.x0 + 0.01)
      expect(q.y).toBeGreaterThanOrEqual(0)
    }
  })
  it('writes valid PDF files', () => {
    const k = [order('kurti'), order('salwar', 1)],
      c = rollOf(44),
      p = arrange(k.flatMap(piecesFor), k, c),
      j = order('jhabla'),
      s = SCRAPS[0]
    const files = {
      'kurti.pdf': patternPdf(makeBook([k[0]], true), "Women's Kurti"),
      'jhabla.pdf': patternPdf(makeBook([j], true), 'Jhabla (test)'),
      'plan-roll.pdf': planPdf(p, k, c, "Women's Kurti and Women's Salwar"),
      'plan-scrap.pdf': planPdf(arrange(piecesFor(j), [j], s), [j], s, 'Jhabla'),
    }
    for (const [n, b] of Object.entries(files)) {
      const t = new TextDecoder('latin1').decode(b),
        at = +t.match(/startxref\n(\d+)/)![1]
      expect(t.startsWith('%PDF-1.4')).toBe(true)
      expect(t.slice(at, at + 4)).toBe('xref')
      ;[...t.matchAll(/^(\d{10}) 00000 n/gm)].forEach((m, i) =>
        expect(t.slice(+m[1]).startsWith(`${i + 1} 0 obj`)).toBe(true),
      )
      if (out) writeFileSync(`${out}/${n}`, b)
    }
  })
})
