// Looks up the words for the chosen language.
import { settings } from '../settings'
import { en } from './en'
import { hi } from './hi'

export type Key = keyof typeof en
type Values = Record<string, string | number>
const WORDS: Record<'en' | 'hi', Record<Key, string>> = { en, hi }
const fill = (s: string, v?: Values) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m)) : s)
export const t = (key: Key, v?: Values) => fill(WORDS[settings().lang][key], v)
export const has = (key: string): key is Key => key in en
/** Like t, for something counted: uses the _one wording when there is exactly one. */
export const tn = (key: Key, n: number, v?: Values) => {
  const one = `${key}_one`
  return t(n === 1 && has(one) ? one : key, { n, ...v })
}
