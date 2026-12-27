// Looks up the words for the chosen language.
import { en } from './en'

export type Key = keyof typeof en
type Values = Record<string, string | number>
const fill = (s: string, v?: Values) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m)) : s)
export const t = (key: Key, v?: Values) => fill(en[key], v)
/** Like t, for something counted: uses the _one wording when there is exactly one. */
export const tn = (key: Key, n: number, v?: Values) => {
  const one = `${key}_one` as Key
  return t(n === 1 && one in en ? one : key, { n, ...v })
}
