import { expect, it } from 'vitest'
import { Pt } from './geometry'
import { labelFor } from './label'

const box = (w: number, h: number): Pt[] => [
  [0, 0],
  [w, 0],
  [w, h],
  [0, h],
]
const at = (w: number, h: number, name = 'Side panel') => labelFor(name, box(w, h), [w / 2, h / 2], 3)
it('writes a name on one line, on two, up the piece, or not at all', () => {
  expect(at(40, 20)).toMatchObject({ lines: ['Side panel'], upright: false })
  expect(at(12, 20)).toMatchObject({ lines: ['Side', 'panel'], upright: false })
  expect(at(5, 30, 'Sleeve')).toMatchObject({ lines: ['Sleeve'], upright: true })
  expect(at(5, 5)).toBe(null)
})
