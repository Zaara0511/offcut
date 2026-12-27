import { expect, it } from 'vitest'
import { SCRAPS, piecesFor } from './data'
import { STEPS, before, tidyFlow } from './flow'
import { answer } from './fits'
import { sizeOf, garment } from './garments'
import { empty, makeOrder, reduce } from './store'

it('Back always leads one step nearer the home screen', () => {
  for (const f of ['scrap', 'order', 'new'] as const) {
    let s = before(f, 'cut'),
      n = 1
    while (s) {
      s = before(f, s)
      n++
    }
    expect(n).toBe(STEPS[f].length)
  }
})
it('ignores a saved draft that can no longer be drawn', () => {
  const o = makeOrder('tote')
  expect(tidyFlow({ flow: 'order', draft: { order: o, on: 'indigo' } })).toEqual({
    flow: 'order',
    draft: { order: o, on: 'indigo' },
  })
  expect(tidyFlow({ flow: 'nope', draft: { order: { ...o, garment: 'gone' } } })).toEqual({
    flow: 'scrap',
    draft: null,
  })
  expect(tidyFlow({ draft: { order: { ...o, m: {} } } }).draft).toBeNull()
  expect(tidyFlow('x')).toEqual({ flow: 'scrap', draft: null })
})
it('moving a garment between cloths is one step to undo', () => {
  const o = makeOrder('tote'),
    now = { cloth: 'indigo', boards: { indigo: { orders: [o], pieces: piecesFor(o), width: 44 }, rose: empty() } },
    moved = reduce(
      { past: [], now, future: [] },
      { type: 'boards', cloth: 'rose', boards: { indigo: empty(), rose: now.boards.indigo } },
    )
  expect(moved.now.cloth).toBe('rose')
  expect(moved.now.boards.indigo.orders).toHaveLength(0)
  expect(reduce(moved, { type: 'undo' }).now).toEqual(now)
})
it('finds the biggest size that fits, and says no to what cannot', () => {
  const base = { orders: [], fixed: [] },
    best = answer({ key: 'a', garment: 'jhabla', ...base }, SCRAPS[0])
  expect(best?.whole).toBe(true)
  const same = { ...makeOrder('jhabla'), size: best!.order.size, m: sizeOf(garment('jhabla'), best!.order.size) }
  expect(answer({ key: 'b', order: same, ...base }, SCRAPS[0])?.whole).toBe(true)
  expect(answer({ key: 'c', order: makeOrder('kurta'), ...base }, SCRAPS[0])).toBeNull()
})
