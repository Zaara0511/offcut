import { afterEach, expect, it } from 'vitest'
import { ruler } from './ruler'
import { setSettings } from './settings'
import { checkSize, long } from './units'

afterEach(() => setSettings({ lang: 'en', unit: 'in' }))
it('marks the tape in the chosen unit, and names the unit at every number', () => {
  const inch = ruler(100, 11)
  expect(inch.labels.map(l => l.text)).toEqual([
    '5 inch',
    '10 inch',
    '15 inch',
    '20 inch',
    '25 inch',
    '30 inch',
    '35 inch',
  ])
  expect(inch.labels[1].at).toBeCloseTo(25.4)
  setSettings({ unit: 'cm' })
  expect(ruler(100, 11).labels.map(l => l.text)).toEqual(['20 cm', '40 cm', '60 cm', '80 cm', '100 cm'])
  setSettings({ lang: 'hi' })
  expect(ruler(45, 11).labels.map(l => l.text)).toEqual(['20 सेमी', '40 सेमी'])
})
it('never crowds the numbers, and puts a long mark at each one', () => {
  for (const unit of ['in', 'cm'] as const) {
    setSettings({ unit })
    for (const [long, room] of [
      [12, 1.3],
      [80, 9],
      [300, 40],
      [900, 100],
    ]) {
      const r = ruler(long, room)
      expect(r.labels.length).toBeGreaterThan(0)
      r.labels.forEach((l, i) => {
        expect(l.at - (r.labels[i - 1]?.at ?? 0)).toBeGreaterThanOrEqual(room - 1e-6)
        expect(l.at).toBeLessThanOrEqual(long + 1e-6)
        expect(r.ticks.some(k => k.big && Math.abs(k.at - l.at) < 1e-6)).toBe(true)
      })
    }
  }
})
it('checks prints with a square in the chosen unit', () => {
  expect([long(checkSize().square, 0), long(checkSize().line, 0)]).toEqual(['2 inch', '4 inch'])
  setSettings({ unit: 'cm' })
  expect([long(checkSize().square, 0), long(checkSize().line, 0)]).toEqual(['5 cm', '10 cm'])
})
