import { expect, it } from 'vitest'
import { has } from './i18n'
import { TIPS, tidyTour } from './tips'

it('has words for every tip, and keeps each one short', () => {
  for (const tips of Object.values(TIPS)) {
    expect(tips.length).toBeLessThanOrEqual(4)
    for (const tip of tips) expect([tip.say, has(tip.say)]).toEqual([tip.say, true])
  }
})
it('starts afresh when what was saved is damaged', () => {
  for (const bad of [null, 3, 'x', [], { off: 'yes', seen: 'home' }])
    expect(tidyTour(bad)).toEqual({ off: false, seen: [], run: 0 })
  expect(tidyTour({ off: true, seen: ['home', 4] })).toEqual({ off: true, seen: ['home'], run: 0 })
})
