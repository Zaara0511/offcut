import { expect, it } from 'vitest'
import { SCRAPS, piecesFor } from './data'
import { only, wholeIds } from './jobs'
import { arrange, shapes } from './layout'
import { makeBook } from './sheets'
import { makeOrder } from './store'

it('prints only garments that fit unless asked, and counts their pages', () => {
  const small = makeOrder('jhabla'),
    big = makeOrder('kurti'),
    orders = [small, big],
    a = arrange(piecesFor(small), orders, SCRAPS[0]),
    pieces = [...a, ...arrange(piecesFor(big), orders, SCRAPS[0], shapes(a, orders))],
    ids = wholeIds(orders, pieces, SCRAPS[0])
  expect([...ids]).toEqual([small.id])
  const board = only({ orders, pieces, width: 44 }, ids)
  expect(board.pieces.every(p => p.order === small.id)).toBe(true)
  expect(makeBook(board.orders, true).tiles.length).toBeLessThan(makeBook(orders, true).tiles.length)
}, 30000)
it('does not count a garment with a piece in the wrong place', () => {
  const o = makeOrder('jhabla'),
    p = arrange(piecesFor(o), [o], SCRAPS[0])
  expect(wholeIds([o], p, SCRAPS[0]).size).toBe(1)
  expect(wholeIds([o], [{ ...p[0], x: -40 }, ...p.slice(1)], SCRAPS[0]).size).toBe(0)
})
