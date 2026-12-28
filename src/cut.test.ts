import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Board, SCRAPS, piecesFor } from './data'
import { cutPieces, readCut, sameCut, writeCut } from './cut'
import { arrange, shapes } from './layout'
import { makeOrder } from './store'

const cloth = SCRAPS[0]
const board = (): Board => {
  const small = makeOrder('jhabla'),
    big = makeOrder('kurti'),
    orders = [small, big],
    a = arrange(piecesFor(small), orders, cloth)
  return { orders, width: 44, pieces: [...a, ...arrange(piecesFor(big), orders, cloth, shapes(a, orders))] }
}
beforeEach(() => {
  const kept = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  })
})
afterEach(() => vi.unstubAllGlobals())
it('brings back an unsaved cut after a reload, and forgets it once saved', () => {
  const b = board(),
    pieces = cutPieces(b, cloth, [])
  expect(pieces.length).toBe(b.pieces.filter(p => p.order === b.orders[0].id).length)
  const cut = { cloth: cloth.id, also: [], pieces }
  writeCut(cut)
  expect(readCut(b, cloth)).toEqual(cut)
  writeCut(null)
  expect(readCut(b, cloth)).toBe(null)
})
it('ignores a cut that no longer matches the cloth, or is damaged', () => {
  const b = board(),
    cut = { cloth: cloth.id, also: [], pieces: cutPieces(b, cloth, []) }
  expect(sameCut(cut, b, SCRAPS[1])).toBe(null)
  expect(sameCut(cut, { ...b, orders: [], pieces: [] }, cloth)).toBe(null)
  expect(sameCut(cut, { ...b, pieces: b.pieces.map(p => ({ ...p, on: false })) }, cloth)).toBe(null)
  for (const bad of [null, 3, {}, { ...cut, pieces: [] }, { ...cut, also: 'x' }])
    expect(sameCut(bad, b, cloth)).toBe(null)
})
