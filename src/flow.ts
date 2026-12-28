// The guided flow: the order of the steps for each way in, and the garment being sized.
import { useCallback, useState } from 'react'
import { Order } from './data'
import { allGarments } from './garments'
import { Step } from './route'

/** scrap: I have leftover cloth. order: I have an order. new: I'm buying new cloth. */
export type Flow = 'scrap' | 'order' | 'new'
export const STEPS: Record<Flow, Step[]> = {
  scrap: ['cloth', 'garment', 'size', 'layout', 'cut'],
  order: ['garment', 'size', 'cloth', 'layout', 'cut'],
  new: ['cloth', 'garment', 'size', 'layout', 'cut'],
}
/** The step before this one, or null when the step before is the home screen. */
export const before = (flow: Flow, step: Step): Step | null => STEPS[flow][STEPS[flow].indexOf(step) - 1] ?? null

/** The garment in the Size step. `on` is the cloth it already lies on, if any. */
export type Draft = { order: Order; on: string | null }
type Saved = { flow: Flow; draft: Draft | null }
const KEY = 'offcut-flow-v1'
/** Accepts only a draft that can still be drawn. */
export function tidyFlow(d: unknown): Saved {
  const s = (d && typeof d === 'object' ? d : {}) as Partial<Saved>,
    o = s.draft?.order,
    g = o && allGarments().find(q => q.id === o.garment),
    good =
      !!g &&
      typeof o.id === 'string' &&
      typeof o.size === 'string' &&
      typeof o.who === 'string' &&
      !!o.m &&
      g.fields.every(f => Number.isFinite(o.m[f[0]]))
  return {
    flow: s.flow && s.flow in STEPS ? s.flow : 'scrap',
    draft: good ? { order: o, on: typeof s.draft!.on === 'string' ? s.draft!.on : null } : null,
  }
}
export function useFlow() {
  const [s, set] = useState<Saved>(() => {
    try {
      return tidyFlow(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
    } catch {
      return tidyFlow(null)
    }
  })
  const change = useCallback((v: Partial<Saved>) => {
    set(old => {
      const next = { ...old, ...v }
      try {
        localStorage.setItem(KEY, JSON.stringify(next))
      } catch {
        /* remembered until the page closes */
      }
      return next
    })
  }, [])
  return { ...s, change }
}
