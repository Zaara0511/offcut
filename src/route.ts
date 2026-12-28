// Which screen is showing. It lives in the address, so the phone's own Back button works.
import { useSyncExternalStore } from 'react'

export const STEP_NAMES = ['cloth', 'garment', 'size', 'layout', 'cut'] as const
export type Step = (typeof STEP_NAMES)[number]
export type At = 'home' | 'about' | Step | 'scan' | 'pattern' | 'pieces' | 'print' | 'table'
const ALL: At[] = ['home', 'about', ...STEP_NAMES, 'scan', 'pattern', 'pieces', 'print', 'table']
export const isStep = (a: At): a is Step => (STEP_NAMES as readonly string[]).includes(a)
const read = (): At => {
  const h = location.hash.slice(1) as At
  return ALL.includes(h) ? h : 'home'
}
let at: At = typeof location === 'undefined' ? 'home' : read()
const heard = new Set<() => void>()
const set = (to: At) => {
  at = to
  heard.forEach(f => f())
  scrollTo(0, 0)
}
/** Asked before the browser's Back or Forward button changes the screen. Returning false stops it. */
let guard: ((to: At) => boolean) | null = null
export const setGuard = (g: typeof guard) => {
  guard = g
}
/** The screens behind this one, so Back inside the app and the browser's Back agree. */
const trail: At[] = [at]
const follow = (to: At) => {
  if (trail[trail.length - 2] === to) trail.pop()
  else trail.push(to)
}
export function go(to: At) {
  if (to === at) return
  trail.push(to)
  set(to)
  location.hash = to
}
/** Goes back to a screen. Steps back in the browser's history when that is where it leads. */
export function goBackTo(to: At) {
  if (to === at) return
  if (trail[trail.length - 2] !== to) return go(to)
  trail.pop()
  set(to)
  history.back()
}
if (typeof window !== 'undefined')
  addEventListener('hashchange', () => {
    const to = read()
    if (to === at) return
    if (guard && !guard(to)) {
      history.pushState(null, '', `#${at}`)
      return
    }
    follow(to)
    set(to)
  })
export const useAt = () =>
  useSyncExternalStore(
    f => {
      heard.add(f)
      return () => heard.delete(f)
    },
    () => at,
  )
