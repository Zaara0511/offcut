// Turns a scanned paper pattern into a garment. Kept apart from library.ts so the fit worker can use it.
import { Garment } from './garments'
import { Pt, toPath } from './geometry'

export type MyPart = { key: string; name: string; qty: number; mirror: boolean; seam: boolean; poly: Pt[] }
export type MyPattern = { id: string; name: string; parts: MyPart[] }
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
