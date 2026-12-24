import { describe, expect, it } from 'vitest'
import { GARMENTS, along, garment, sizeOf } from './garments'
import { Pt, pathToPoly } from './geometry'
// A layout can be perfect and the garment still impossible to sew. These check the seams against each other.
const len = (p: Pt[]) => p.slice(1).reduce((t, q, i) => t + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0)
const each = (ids: string[], f: (p: Record<string, Pt[]>, m: Record<string, number>, tag: string) => void) => {
  for (const id of ids)
    for (const size of Object.keys(garment(id).sizes)) {
      const m = sizeOf(garment(id), size)
      f(
        Object.fromEntries(
          garment(id)
            .draft(m)
            .map(p => [p.key, pathToPoly(p.d)]),
        ),
        m,
        `${id} ${size}`,
      )
    }
}
/** From the shoulder tip round to the underarm on the right side, whether the piece is whole or half. */
const hole = (p: Pt[], drop: number) => {
  const n = p.findIndex((q, k) => k > 0 && q[1] === 0 && q[0] > 0),
    i = p.findIndex((q, k) => k > n && Math.abs(q[1] - drop) < 0.001)
  return len(p.slice(i, i + 13))
}
const cap = (p: Pt[]) => len(p.slice(0, 25)),
  widest = (p: Pt[]) => Math.max(...p.map(q => q[0])) - Math.min(...p.map(q => q[0]))
const report: string[] = []

describe('garments can actually be sewn', () => {
  it('every sleeve matches its armholes', () => {
    each(['blouse', 'kurti', 'tee'], (p, _, t) => {
      const h = hole(p.front, 1.4) + hole(p.back, 1.4),
        e = cap(p.sleeve) / h - 1
      report.push(
        `${t}: armhole ${h.toFixed(1)}, sleeve top ${cap(p.sleeve).toFixed(1)}, sleeve width ${(-2 * p.sleeve[0][0]).toFixed(1)}`,
      )
      expect([t, e > 0 && e < 0.05]).toEqual([t, true])
    })
    each(['frock'], (p, _, t) => {
      const h = hole(p.bfront, 0.9) + hole(p.bback, 0.9),
        e = cap(p.sleeve) / h - 1
      report.push(`${t}: armhole ${h.toFixed(1)}, sleeve top ${cap(p.sleeve).toFixed(1)} (gathered)`)
      expect([t, e > 0.08 && e < 0.16]).toEqual([t, true])
    })
    each(['shirt', 'wshirt'], (p, _, t) => {
      const i = p.back.findIndex((q, k) => k > 0 && q[1] === 0),
        h = hole(p.front, 1.4) + len(p.back.slice(i, i + 13)) + 2.4,
        e = cap(p.sleeve) / h - 1
      report.push(
        `${t}: armhole ${h.toFixed(1)}, sleeve top ${cap(p.sleeve).toFixed(1)}, sleeve width ${(-2 * p.sleeve[0][0]).toFixed(1)}`,
      )
      expect([t, e > 0 && e < 0.05]).toEqual([t, true])
    })
    console.log(report.join('\n'))
  })
  it('sleeves are wide enough for the arm', () =>
    each(['blouse', 'kurti', 'tee', 'wshirt', 'shirt'], (p, m, t) =>
      expect([t, -2 * p.sleeve[0][0] > (m.bust ?? m.chest) * 0.32]).toEqual([t, true]),
    ))
  it('clothes go over the head, or open', () => {
    each(['kurti'], (p, _, t) => {
      const n = (q: Pt[]) => len(q.slice(0, 13))
      expect([t, n(p.front) + n(p.back) > 22]).toEqual([t, true])
    })
    for (const [id, k] of [
      ['jhabla', 'back'],
      ['frock', 'bback'],
      ['blouse', 'front'],
      ['shirt', 'front'],
      ['wshirt', 'front'],
    ])
      expect([
        id,
        garment(id)
          .draft(sizeOf(garment(id), garment(id).start))
          .find(p => p.key === k)!.qty,
      ]).toEqual([id, 2])
    expect(garment('kurta').draft(sizeOf(garment('kurta'), 'M'))[0].darts).toHaveLength(1)
    each(['tee'], (p, _, t) => {
      const n = len(p.front.slice(0, 13)) + len(p.back.slice(0, 13)),
        r = widest(p.rib) / n
      expect([t, r > 0.8 && r < 0.95]).toEqual([t, true])
    })
  })
  it('collars match necklines, and necklines match necks', () => {
    each(['shirt', 'wshirt'], (p, m, t) => {
      const nw = p.front.reduce((a, q) => (q[1] === 0 ? q[0] : a), 0),
        i = p.front.findIndex(q => q[0] === 0),
        n = 2 * len(p.front.slice(i, i + 13)) + along(`M${-nw} 0Q0 2.4 ${nw} 0`)
      expect([t, Math.abs(widest(p.collar) - n) < 0.05]).toEqual([t, true])
      expect([t, Math.abs(n - (m.neck ?? m.bust * 0.39) - 0.5) < 0.05]).toEqual([t, true])
    })
    each(['kurta'], (p, m, t) => {
      const n = len(p.front.slice(0, 13)) + len(p.back.slice(0, 13))
      expect([t, Math.abs(widest(p.band) - n - 1) < 0.05, Math.abs(n - m.neck - 0.5) < 0.05]).toEqual([t, true, true])
    })
  })
  it('trouser legs and waistbands match', () =>
    each(['trousers', 'wpants'], (p, m, t) => {
      // Points run: waist, seat curve, fork, hem, hem, side.
      const inner = (q: Pt[]) => Math.hypot(q[14][0] - q[15][0], q[14][1] - q[15][1]),
        outer = (q: Pt[]) => len(q.slice(16, 30)),
        waist = (q: Pt[]) => Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1])
      report.push(
        `${t}: inside leg ${inner(p.front).toFixed(1)}/${inner(p.back).toFixed(1)}, side ${outer(p.front).toFixed(1)}/${outer(p.back).toFixed(1)}`,
      )
      expect([
        t,
        Math.abs(inner(p.front) - inner(p.back)) < 0.6,
        Math.abs(outer(p.front) - outer(p.back)) < 0.6,
      ]).toEqual([t, true, true])
      const sewn = 2 * waist(p.front) + 2 * (waist(p.back) - 0.95)
      expect([t, 2 * widest(p.band) - sewn > 0.4 && 2 * widest(p.band) - sewn < 2, sewn >= m.waist]).toEqual([
        t,
        true,
        true,
      ])
    }))
  it('no garment is forgotten here', () =>
    expect(GARMENTS.map(g => g.id).sort()).toEqual([
      'blouse',
      'frock',
      'jhabla',
      'kurta',
      'kurti',
      'pouch',
      'pyjama',
      'salwar',
      'shirt',
      'tee',
      'tote',
      'trousers',
      'wpants',
      'wshirt',
    ]))
})
