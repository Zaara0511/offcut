// The first-visit tips: which part of each screen to point at, and what to say about it.
import { useSyncExternalStore } from 'react'
import { Key } from './i18n'

export type Tip = {
  /** What to point at. With several selectors, the first one that can be seen is used. */
  at: string[]
  say: Key
  /** Wait for it to appear, such as a button that is off until a check is done. Other missing tips are skipped. */
  wait?: boolean
}
export const TIPS = {
  home: [{ at: ['.ways'], say: 'tour.home' }],
  cloth: [
    { at: ['.picks li:first-child button'], say: 'tour.cloth' },
    { at: ['[data-tour="scan"]'], say: 'tour.scan' },
  ],
  width: [{ at: ['.rolls'], say: 'tour.width' }],
  // Only a cloth that really is a match; when none is, the page already says so.
  match: [{ at: ['.hang li:has(em.top) button'], say: 'tour.match', wait: true }],
  // Pointed at only once everything is checked, because the cards change places then.
  garment: [{ at: ['.cards[aria-busy="false"] li:first-child button'], say: 'tour.garment', wait: true }],
  any: [{ at: ['.cards li:first-child button'], say: 'tour.any' }],
  size: [
    { at: ['.sizes'], say: 'tour.size' },
    { at: ['[data-tour="place"]:enabled'], say: 'tour.place', wait: true },
  ],
  layout: [
    { at: ['.piece'], say: 'tour.piece' },
    { at: ['.tidy'], say: 'tour.fit' },
    { at: ['.ticket .handle', '.ticket'], say: 'tour.ticket' },
    { at: ['.bar .go:enabled'], say: 'tour.next', wait: true },
  ],
  cut: [
    { at: ['[data-tour="print"]'], say: 'tour.print' },
    { at: ['.bar .go:enabled'], say: 'tour.mark' },
  ],
} satisfies Record<string, Tip[]>
export type Screen = keyof typeof TIPS

type Saved = { off: boolean; seen: string[]; /** Goes up when the tips are asked for again. */ run: number }
const KEY = 'offcut-tour-v1'
/** Reads what was saved, whatever state it is in. */
export function tidyTour(d: unknown): Saved {
  const s = (d && typeof d === 'object' ? d : {}) as Partial<Saved>
  return {
    off: s.off === true,
    seen: Array.isArray(s.seen) ? s.seen.filter(q => typeof q === 'string') : [],
    run: 0,
  }
}
let now = (() => {
  try {
    return tidyTour(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return tidyTour(null)
  }
})()
const heard = new Set<() => void>()
const set = (v: Partial<Saved>) => {
  now = { ...now, ...v }
  try {
    localStorage.setItem(KEY, JSON.stringify({ off: now.off, seen: now.seen }))
  } catch {
    /* remembered until the page closes */
  }
  heard.forEach(f => f())
}
export const tour = () => now
export const seenTips = (screen: string) => now.seen.includes(screen) || set({ seen: [...now.seen, screen] })
export const skipTips = () => set({ off: true })
/** "Show me how": every screen explains itself once more, starting with this one. */
export const replayTips = () => set({ off: false, seen: [], run: now.run + 1 })
export const useTour = () =>
  useSyncExternalStore(
    f => {
      heard.add(f)
      return () => heard.delete(f)
    },
    () => now,
  )
