// Language and units: chosen once, used everywhere, remembered on this device.
import { useSyncExternalStore } from 'react'

export type Lang = 'en' | 'hi'
export type Unit = 'in' | 'cm'
type Settings = { lang: Lang; unit: Unit }
const KEY = 'offcut-settings-v1'
const first = (): Settings => {
  const s: Settings = {
    lang: typeof navigator !== 'undefined' && /^hi\b/i.test(navigator.language ?? '') ? 'hi' : 'en',
    unit: 'in',
  }
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (d?.lang === 'en' || d?.lang === 'hi') s.lang = d.lang
    if (d?.unit === 'in' || d?.unit === 'cm') s.unit = d.unit
  } catch {
    /* first visit, or storage is blocked */
  }
  return s
}
let now = first()
const heard = new Set<() => void>()
const show = () => {
  if (typeof document !== 'undefined') document.documentElement.lang = now.lang
}
show()
export const settings = () => now
export function setSettings(v: Partial<Settings>) {
  now = { ...now, ...v }
  try {
    localStorage.setItem(KEY, JSON.stringify(now))
  } catch {
    /* remembered until the page closes */
  }
  show()
  heard.forEach(f => f())
}
/** Call once in each top-level screen: everything inside is drawn again when a setting changes. */
export const useSettings = () =>
  useSyncExternalStore(
    f => {
      heard.add(f)
      return () => heard.delete(f)
    },
    () => now,
  )
