import { readFileSync, readdirSync } from 'node:fs'
import { expect, it } from 'vitest'
// Phase 4 once squashed the cutting table because a print style shared its class name.
// These names belong to the table's drawing, so no other screen may style or use them.
const OWN = ['plan', 'thinking', 'cutting', 'cut', 'mat', 'piece', 'held', 'sel', 'dim']
const read = (f: string) => readFileSync(`src/${f}`, 'utf8')
it("other screens keep off the cutting table's class names", () => {
  for (const f of readdirSync('src').filter(f => f.endsWith('.tsx') && !['App.tsx', 'PieceView.tsx'].includes(f)))
    for (const [, c] of read(f).matchAll(/className="([^"]*)"/g))
      for (const w of c.split(' ')) expect([f, w, OWN.includes(w)]).toEqual([f, w, false])
  expect(read('styles.css')).not.toMatch(/\.plan\b/)
})
