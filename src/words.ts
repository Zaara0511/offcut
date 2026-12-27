// Small helpers for putting layouts into words.
import { Order, Piece, partOf } from './data'
import { garment, inWords } from './garments'
import { t } from './i18n'

/** "a, b and c" */
export const list = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
export const nameOf = (o: Pick<Order, 'garment'>) => garment(o.garment).name
/** "Women's kurti", where the name alone could be anyone's. */
export const fullName = (id: string) => {
  const g = garment(id)
  return g.group === 'Women' || g.group === 'Men' ? `${g.group}'s ${inWords(g)}` : g.name
}
/** "Size M", "Meena's size" or "Custom size". */
export const sizeOfOrder = (o: Order) =>
  o.size ? t('size.is', { size: sizeWord(o.size) }) : o.who ? t('size.of', { who: o.who }) : t('size.custom')
/** A size as it is written on a button. */
export const sizeWord = (s: string) => s
/** Names the pieces that didn't fit, such as "the back and 2 × sleeve". */
export function missing(off: Piece[], orders: Order[]) {
  const count = new Map<string, number>()
  for (const p of off) {
    const name = partOf(p, orders).name.toLowerCase()
    count.set(name, (count.get(name) ?? 0) + 1)
  }
  return list([...count].map(([name, n]) => (n > 1 ? `${n} × ${name}` : `the ${name}`)))
}
