// The tailor's own scraps and patterns, kept on this device.
import { useState } from 'react'
import { Cloth, SCRAPS } from './data'
import { Garment, setMine } from './garments'
import { Pt, area, grow, toPath } from './geometry'

export type Flaw = { at: Pt; r: number; kind: 'stain' | 'hole' }
/** What a tailor would want to look a scrap up by. */
export type Info = { kind?: string; colour?: string; place?: string; added?: number }
export type MyScrap = Info & {
  id: string
  name: string
  edge: Pt[]
  flaws: Flaw[]
  gaps?: Pt[][]
  img?: string
  box?: { x: number; y: number; w: number; h: number }
  fabric?: string
}
export type MyPart = { key: string; name: string; qty: number; mirror: boolean; seam: boolean; poly: Pt[] }
export type MyPattern = { id: string; name: string; parts: MyPart[] }
/** One cutting job, for the running total. Areas in square cm. */
export type Cut = { at: number; what: string; area: number; scrap: boolean }
export type Library = { scraps: MyScrap[]; patterns: MyPattern[]; hidden: string[]; cuts: Cut[] }
export const KINDS = ['Cotton', 'Silk', 'Linen', 'Wool', 'Synthetic', 'Knit', 'Denim', 'Other']
export const COLOURS: Record<string, string> = {
  red: '#c62828',
  orange: '#f08a24',
  yellow: '#ffd02e',
  green: '#2e7d4f',
  blue: '#26327f',
  purple: '#7b3fa0',
  pink: '#e5386d',
  brown: '#7a4b2a',
  cream: '#f6ead2',
  white: '#ffffff',
  grey: '#8d9391',
  black: '#1b1b1b',
}
export const SAMPLES: Record<string, Info> = {
  indigo: { kind: 'Cotton', colour: 'blue', place: 'Sample' },
  rose: { kind: 'Cotton', colour: 'pink', place: 'Sample' },
  mustard: { kind: 'Linen', colour: 'yellow', place: 'Sample' },
}
const PRINTS = ['print', 'stripe', 'check', 'dot']
export const MARGIN = 0.5

function crosses(p: Pt[]) {
  const s = (a: Pt, b: Pt, c: Pt) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  for (let i = 0; i < p.length; i++)
    for (let j = i + 2; j < p.length; j++) {
      if (i === 0 && j === p.length - 1) continue
      const a = p[i],
        b = p[i + 1],
        c = p[j],
        d = p[(j + 1) % p.length]
      if (s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0) return true
    }
  return false
}
/** The usable cloth: half a centimetre inside the edge, to allow for fraying and small scanning errors. */
export function usable(edge: Pt[]): Pt[] {
  for (const m of [MARGIN, MARGIN / 2]) {
    const p = grow(edge, -m)
    if (p.length > 2 && !crosses(p) && area(p) < area(edge) && area(p) > area(edge) * 0.6) return p
  }
  return edge
}
export const toCloth = (s: MyScrap): Cloth => {
  const poly = usable(s.edge),
    gaps = s.gaps ?? []
  return {
    id: s.id,
    name: s.name,
    fabric: s.img ? `own-${s.id}` : (s.fabric ?? 'dot'),
    poly,
    edge: s.edge,
    gaps,
    area: area(poly) - gaps.reduce((t, g) => t + area(g), 0),
    grain: 0,
    roll: false,
    flaws: s.flaws,
    photo: s.img && s.box ? { img: s.img, ...s.box } : undefined,
  }
}
export const toGarment = (p: MyPattern): Garment => ({
  id: p.id,
  group: 'Mine',
  name: p.name,
  fields: [
    ['w', 'Width %', 60, 160],
    ['l', 'Length %', 60, 160],
  ],
  sizes: { 'As scanned': [100, 100] },
  start: 'As scanned',
  draft: m =>
    p.parts.map(q => ({
      key: q.key,
      name: q.name,
      qty: q.qty,
      mirror: q.mirror,
      seam: q.seam ? 0 : undefined,
      d: toPath(
        q.poly.map(([x, y]): Pt => [(x * m.w) / 254, (y * m.l) / 254]),
        4,
      ),
    })),
})

// ---------- Saving ----------
const pts = (p: unknown): p is Pt[] =>
  Array.isArray(p) && p.length > 2 && p.every(q => Array.isArray(q) && q.length === 2 && q.every(Number.isFinite))
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : undefined)
/** Accepts only well-formed items, whether from this device or a backup file. */
export function tidy(d: unknown): Library {
  const l = (d && typeof d === 'object' ? d : {}) as Partial<Library>,
    arr = <T>(v: T[] | undefined) => (Array.isArray(v) ? v.filter(q => q && typeof q === 'object') : [])
  return {
    scraps: arr(l.scraps)
      .filter(
        s =>
          typeof s.id === 'string' &&
          /^[\w-]{1,60}$/.test(s.id) &&
          pts(s.edge) &&
          ((typeof s.img === 'string' &&
            /^data:image\/(jpeg|png|webp);base64,/.test(s.img) &&
            !!s.box &&
            [s.box.x, s.box.y, s.box.w, s.box.h].every(Number.isFinite)) ||
            PRINTS.includes(s.fabric ?? '')),
      )
      .map(s => ({
        id: s.id,
        name: text(s.name, 40) || 'Scrap',
        edge: s.edge,
        gaps: Array.isArray(s.gaps) ? s.gaps.filter(pts) : [],
        flaws: arr(s.flaws).filter(f => Array.isArray(f.at) && [f.at[0], f.at[1], f.r].every(Number.isFinite)),
        img: s.img,
        box: s.box,
        fabric: s.fabric,
        kind: KINDS.includes(s.kind ?? '') ? s.kind : undefined,
        colour: s.colour && s.colour in COLOURS ? s.colour : undefined,
        place: text(s.place, 40),
        added: Number.isFinite(s.added) ? s.added : undefined,
      })),
    patterns: arr(l.patterns)
      .filter(
        p =>
          typeof p.id === 'string' &&
          /^mine-[\w-]{1,40}$/.test(p.id) &&
          Array.isArray(p.parts) &&
          p.parts.length > 0 &&
          p.parts.every(q => pts(q.poly)),
      )
      .map(p => ({
        id: p.id,
        name: text(p.name, 40) || 'My pattern',
        parts: p.parts.map(q => ({
          key: String(q.key),
          name: text(q.name, 40) || 'Piece',
          qty: Math.max(1, Math.min(8, Math.round(q.qty) || 1)),
          mirror: !!q.mirror,
          seam: !!q.seam,
          poly: q.poly,
        })),
      })),
    hidden: Array.isArray(l.hidden) ? l.hidden.filter(h => h in SAMPLES) : [],
    cuts: arr(l.cuts)
      .filter(c => [c.at, c.area].every(Number.isFinite))
      .map(c => ({ at: c.at, area: c.area, scrap: !!c.scrap, what: text(c.what, 80) ?? '' })),
  }
}
const KEY = 'offcut-library-v1'
/** A small wrapper round IndexedDB, which has room for hundreds of photos where localStorage holds about fifty. */
function shelf<T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((ok, no) => {
    const late = setTimeout(() => no(new Error('slow')), 4000),
      open = indexedDB.open('offcut', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('kv')
    open.onerror = () => {
      clearTimeout(late)
      no(open.error)
    }
    open.onsuccess = () => {
      const db = open.result,
        t = db.transaction('kv', mode),
        r = act(t.objectStore('kv'))
      t.oncomplete = () => {
        clearTimeout(late)
        db.close()
        ok(r.result)
      }
      t.onabort = t.onerror = () => {
        clearTimeout(late)
        db.close()
        no(t.error)
      }
    }
  })
}
async function store(l: Library): Promise<boolean> {
  try {
    await shelf('readwrite', s => s.put(l, 'library'))
    try {
      localStorage.removeItem(KEY)
    } catch {
      /* nothing to tidy */
    }
    return true
  } catch {
    /* try the smaller shelf */
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(l))
    return true
  } catch {
    return false
  }
}

let first: Library = tidy(null)
const cache = new Map<string, { s: MyScrap; c: Cloth }>()
export const clothsOf = (l: Library) => [
  ...SCRAPS.filter(s => !l.hidden.includes(s.id)),
  ...l.scraps.map(s => {
    let e = cache.get(s.id)
    if (!e || e.s.edge !== s.edge || e.s.name !== s.name) cache.set(s.id, (e = { s, c: toCloth(s) }))
    return e.c
  }),
]
export const firstCloths = () => clothsOf(first)
/** Must finish before React starts, so the saved table can be checked against it. */
export async function openLibrary() {
  let d: unknown = null
  try {
    d = await shelf('readonly', s => s.get('library'))
  } catch {
    /* no IndexedDB here */
  }
  if (!d) {
    try {
      d = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    } catch {
      /* nothing saved */
    }
    first = tidy(d)
    if (d) void store(first)
  } else first = tidy(d)
  setMine(first.patterns.map(toGarment))
}

export function useLibrary() {
  const [lib, setLib] = useState(() => first)
  /** Resolves to false when the browser wouldn't keep it; the change then lasts until the page closes. */
  const write = (l: Library) => {
    setMine(l.patterns.map(toGarment))
    first = l
    setLib(l)
    return store(l)
  }
  return {
    ...lib,
    all: lib,
    cloths: clothsOf(lib),
    addScraps: (s: MyScrap[], less?: string, cut?: Cut) =>
      write({
        ...lib,
        scraps: [...lib.scraps.filter(q => q.id !== less), ...s],
        cuts: cut ? [...lib.cuts, cut] : lib.cuts,
      }),
    editScrap: (id: string, v: Info & { name?: string }) =>
      write({ ...lib, scraps: lib.scraps.map(s => (s.id === id ? { ...s, ...v } : s)) }),
    fillColours: (c: Record<string, string>) =>
      write({ ...first, scraps: first.scraps.map(s => (c[s.id] ? { ...s, colour: c[s.id] } : s)) }),
    dropScrap: (id: string) =>
      write(
        id in SAMPLES
          ? { ...lib, hidden: [...lib.hidden, id] }
          : { ...lib, scraps: lib.scraps.filter(s => s.id !== id) },
      ),
    showSamples: () => write({ ...lib, hidden: [] }),
    putPattern: (p: MyPattern) => write({ ...lib, patterns: [...lib.patterns.filter(q => q.id !== p.id), p] }),
    dropPattern: (id: string) => write({ ...lib, patterns: lib.patterns.filter(p => p.id !== id) }),
    /** Adds whatever a backup has that this device doesn't. */
    merge: (d: Library) => {
      const s = d.scraps.filter(q => !lib.scraps.some(p => p.id === q.id)),
        p = d.patterns.filter(q => !lib.patterns.some(r => r.id === q.id)),
        c = d.cuts.filter(q => !lib.cuts.some(r => r.at === q.at))
      return {
        scraps: s.length,
        patterns: p.length,
        kept: write({
          ...lib,
          scraps: [...lib.scraps, ...s],
          patterns: [...lib.patterns, ...p],
          cuts: [...lib.cuts, ...c],
        }),
      }
    },
  }
}

/** The colour a person would call this cloth, from a list of its pixels. */
export function nameColour(rgb: number[][]): string {
  const votes: Record<string, number> = {}
  for (const [r, g, b] of rgb) {
    const hi = Math.max(r, g, b),
      lo = Math.min(r, g, b),
      d = hi - lo,
      l = (hi + lo) / 510,
      s = hi ? d / hi : 0
    let h = d ? (hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 : 0
    const n =
      l < 0.13
        ? 'black'
        : s < 0.13
          ? l > 0.85
            ? 'white'
            : l < 0.25
              ? 'black'
              : 'grey'
          : l > 0.8 && s < 0.28 && h > 20 && h < 70
            ? 'cream'
            : h < 14 || h >= 346
              ? l > 0.62
                ? 'pink'
                : 'red'
              : h < 42
                ? hi < 165
                  ? 'brown'
                  : 'orange'
                : h < 68
                  ? 'yellow'
                  : h < 172
                    ? 'green'
                    : h < 255
                      ? 'blue'
                      : h < 295
                        ? 'purple'
                        : 'pink'
    votes[n] = (votes[n] ?? 0) + 0.35 + s
  }
  return Object.entries(votes).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'grey'
}
