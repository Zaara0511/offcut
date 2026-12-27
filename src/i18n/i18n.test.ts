import { readFileSync, readdirSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { COLOURS, KINDS } from '../library'
import { SCRAPS } from '../data'
import { GARMENTS, sizeOf } from '../garments'
import { setSettings } from '../settings'
import { inUnit, long, rollWidth, size2, toCm } from '../units'
import { fullName, partName, sizeWord } from '../words'
import { en } from './en'
import { hi } from './hi'
import { has, t, tn } from './index'

const holes = (s: string) => [...s.matchAll(/\{\w+\}/g)].map(m => m[0]).sort()
afterEach(() => setSettings({ lang: 'en', unit: 'in' }))
describe('words', () => {
  it('has the same keys and the same {names} in Hindi as in English', () => {
    expect(Object.keys(hi).sort()).toEqual(Object.keys(en).sort())
    for (const k of Object.keys(en) as (keyof typeof en)[]) {
      expect([k, holes(hi[k])]).toEqual([k, holes(en[k])])
      expect([k, hi[k].trim().length > 0]).toEqual([k, true])
    }
  })
  it('names every built-in garment, piece, measurement, size, cloth, kind and colour', () => {
    const need: string[] = [
      ...SCRAPS.map(c => `cloth.${c.id}`),
      ...KINDS.map(k => `kind.${k}`),
      ...Object.keys(COLOURS).map(c => `colour.${c}`),
    ]
    for (const g of GARMENTS) {
      need.push(`g.${g.id}`, `group.${g.group}`, ...g.fields.map(f => `field.${f[1]}`))
      if (g.note) need.push(`note.${g.id}`)
      for (const p of g.draft(sizeOf(g, g.start))) need.push(`part.${p.name}`)
      for (const s of Object.keys(g.sizes)) if (!/^(X?[SML]|[\d-]+ (mo|yr))$/.test(s)) need.push(`sz.${s}`)
      expect(t(`g.${g.id}` as keyof typeof en)).toBe(g.name)
    }
    expect(need.filter(k => !has(k))).toEqual([])
  })
  it('switches language and unit together everywhere', () => {
    expect(fullName('kurti')).toBe("Women's kurti")
    expect(tn('print.pages', 1)).toBe('1 page')
    expect([long(29.7), size2(80, 65), rollWidth(44)]).toEqual(['11.7 inch', '31 × 26 inch', '44 inch'])
    setSettings({ lang: 'hi', unit: 'cm' })
    expect(fullName('kurti')).toBe('लेडीज़ कुर्ती')
    expect(partName({ garment: 'kurti' }, 'Sleeve')).toBe('आस्तीन')
    expect(sizeWord('3-6 mo')).toBe('3-6 महीने')
    expect([long(29.7), size2(80, 65), rollWidth(44)]).toEqual(['29.7 सेमी', '80 × 65 सेमी', '112 सेमी'])
  })
  it('reads a typed length back as the same length', () => {
    for (const unit of ['in', 'cm'] as const) {
      setSettings({ unit })
      expect(toCm(parseFloat(inUnit(82.55, 3)))).toBeCloseTo(82.55, 1)
    }
  })
  it('leaves no English typed straight into a screen', () => {
    const found: string[] = []
    for (const f of readdirSync('src').filter(f => f.endsWith('.tsx'))) {
      const s = readFileSync(`src/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, '')
      for (const [, w] of s.matchAll(/(?:aria-label|title|placeholder|alt)="([^"]*[a-z]{2}[^"]*)"/g))
        found.push(`${f}: ${w}`)
      for (const [, w] of s.matchAll(/^\s+([A-Z][a-z]+(?: [A-Za-z',.]+)+)$/gm)) found.push(`${f}: ${w}`)
      for (const [, w] of s.matchAll(
        /<(?:p|b|h\d|span|button|option|label|small|li|legend|th)[^<>]*>\s*([A-Z][a-z]+[^<>{}]*)</g,
      ))
        found.push(`${f}: ${w}`)
    }
    expect(found.filter(w => !/: (Offcut|English|A4)\s*$/.test(w))).toEqual([])
  })
})
