// Names and small phrases, in the chosen language.
import { Cloth, Order, Piece, partOf } from './data'
import { garment } from './garments'
import { bounds } from './geometry'
import { Key, has, t } from './i18n'
import { size2 } from './units'

/** Translates a built-in name. Names the tailor typed are shown as they are. */
const known = (kind: string, name: string) => {
  const k = `${kind}.${name}`
  return has(k) ? t(k as Key) : name
}
/** "a, b and c" */
export const list = (a: string[]) =>
  a.length < 2 ? a.join('') : t('and', { a: a.slice(0, -1).join(', '), b: a[a.length - 1] })
export const garmentName = (id: string) => {
  const g = garment(id)
  return g.group === 'Mine' ? g.name : known('g', id)
}
export const nameOf = (o: Pick<Order, 'garment'>) => garmentName(o.garment)
/** "Women's kurti", where the name alone could be anyone's. */
export const fullName = (id: string) => {
  const g = garment(id),
    name = garmentName(id)
  return g.group === 'Women' || g.group === 'Men'
    ? t(`whose.${g.group}`, { name: name.toLowerCase().replace('t-shirt', 'T-shirt') })
    : name
}
/** The name of one piece of a garment, such as "Sleeve". */
export const partName = (o: Pick<Order, 'garment'>, name: string) =>
  garment(o.garment).group === 'Mine' ? name : known('part', name)
export const pieceName = (p: Piece, orders: Order[]) =>
  partName(
    orders.find(o => o.id === p.order)!,
    partOf(p, orders).name,
  )
export const fieldName = (label: string) => known('field', label)
export const kindName = (k: string) => known('kind', k)
export const colourName = (c: string) => known('colour', c)
/** Sample cloths and new cloth have built-in names. Others are named by the tailor. */
export const clothName = (c: Pick<Cloth, 'id' | 'name'>) =>
  c.id === 'roll' ? t('cloth.new') : known('cloth', c.id) === c.id ? c.name : known('cloth', c.id)
export const clothSize = (c: Cloth) => {
  const b = bounds(c.edge ?? c.poly)
  return size2(b.x1 - b.x0, b.y1 - b.y0)
}
/** "Size M", "Meena's size" or "Custom size". */
export const sizeOfOrder = (o: Order) =>
  o.size ? t('size.is', { size: sizeWord(o.size) }) : o.who ? t('size.of', { who: o.who }) : t('size.custom')
/** A size as it is written on a button. */
export const sizeWord = (s: string) => {
  const age = s.match(/^([\d-]+) (mo|yr)$/)
  return age ? t(age[2] === 'mo' ? 'age.mo' : 'age.yr', { n: age[1] }) : known('sz', s)
}
/** Names the pieces that didn't fit, such as "the back and 2 × sleeve". */
export function missing(off: Piece[], orders: Order[]) {
  const count = new Map<string, number>()
  for (const p of off) {
    const name = pieceName(p, orders).toLowerCase()
    count.set(name, (count.get(name) ?? 0) + 1)
  }
  return list([...count].map(([name, n]) => (n > 1 ? `${n} × ${name}` : t('the', { name }))))
}
