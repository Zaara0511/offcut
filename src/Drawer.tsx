import { useEffect, useMemo, useState } from 'react'
import { Cross, GarmentIcon, Nearly, Tick } from './art'
import { Cloth, Order } from './data'
import { Answer, Job } from './fits'
import { Group, Measures, SEAM, allGarments, garment, sizeOf } from './garments'
import { Key, t, tn } from './i18n'
import { Shape } from './layout'
import { Book } from './store'
import { Unit, useSettings } from './settings'
import { UnitSwitch } from './Listen'
import { long } from './units'
import { useFits } from './useFits'
import { fieldName, fullName, nameOf, sizeWord } from './words'

const GROUPS: Group[] = ['Women', 'Men', 'Kids', 'Bags', 'Mine']
const show = (v: number, unit: Unit) => String(unit === 'in' ? Math.round(v * 4) / 4 : Math.round(v * 2.54 * 2) / 2)
/** Moving stitches, for anything that takes a moment. */
export const Stitching = ({ children }: { children: React.ReactNode }) => (
  <div className="stitching" role="status">
    <svg viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true">
      <path d="M2 6H198" />
    </svg>
    {children}
  </div>
)

type ListProps = {
  /** The cloth to check against, or null when no cloth is chosen yet. */
  cloth: Cloth | null
  orders: Order[]
  laid: Shape[]
  onPick: (id: string, found?: Answer) => void
  onClear: () => void
  onScan: () => void
  onDrop: (id: string) => void
}
type Mark = 'fits' | 'near' | 'big'
/** The Garment step. What fits the cloth comes first, once everything has been tried. */
export function GarmentList({ cloth, orders, laid, onPick, onClear, onScan, onDrop }: ListProps) {
  const [group, setGroup] = useState<Group | 'All'>('All'),
    [all, setAll] = useState(false)
  // New cloth is as long as you like, so there is nothing to rule out.
  const jobs = useMemo<Job[] | null>(
      () => (cloth && !cloth.roll ? allGarments().map(g => ({ key: g.id, garment: g.id, orders, fixed: laid })) : null),
      [cloth, orders, laid],
    ),
    { got, busy } = useFits(cloth, jobs)
  const markOf = (id: string): Mark | null =>
    !jobs || got[id] === undefined ? null : !got[id] ? 'big' : got[id].whole ? 'fits' : 'near'
  const rank = (id: string) => ['fits', 'near', 'big'].indexOf(markOf(id) ?? 'big')
  const every = allGarments().filter(g => group === 'All' || g.group === group),
    // Sorted only when all the answers are in, so nothing moves under a finger.
    listed = jobs && !busy ? [...every].sort((a, b) => rank(a.id) - rank(b.id)) : every,
    // What is too big waits behind a button, unless there is nothing else to show.
    small = jobs && !busy ? listed.filter(g => markOf(g.id) !== 'big') : listed,
    hidden = small.length ? listed.length - small.length : 0,
    mine = allGarments().filter(g => g.group === 'Mine')
  return (
    <>
      <h2>{t('garment.title')}</h2>
      {cloth && orders.length > 0 && (
        <div className="already">
          <p>
            <b>{t('garment.already')}</b> {orders.map(nameOf).join(', ')}
          </p>
          <button className="clear" onClick={onClear}>
            {t('garment.clear')}
          </button>
        </div>
      )}
      <div className="tabs" role="group" aria-label={t('garment.who')}>
        {(['All', ...GROUPS] as const).map(g => (
          <button key={g} aria-pressed={g === group} onClick={() => setGroup(g)}>
            {t(`group.${g}`)}
          </button>
        ))}
      </div>
      {jobs && busy && <Stitching>{t('garment.checking')}</Stitching>}
      <ul className="cards" aria-busy={busy}>
        {(hidden && !all ? small : listed).map(g => {
          const m = markOf(g.id),
            a = got[g.id]
          return (
            <li key={g.id}>
              <button className={m ?? ''} onClick={() => onPick(g.id, a ?? undefined)}>
                <GarmentIcon id={g.id} />
                <span>
                  {group === 'All' ? fullName(g.id) : nameOf({ garment: g.id })}
                  {g.note && <small>{t(`note.${g.id}` as Key)}</small>}
                  {g.group === 'Mine' && <small>{tn('garment.scanned', g.draft(sizeOf(g, g.start)).length)}</small>}
                </span>
                {m && (
                  <em>
                    {m === 'fits' ? <Tick /> : m === 'near' ? <Nearly /> : <Cross />}
                    {m === 'big'
                      ? t('fit.big.short')
                      : t(m === 'fits' ? 'fit.upto' : 'fit.near', { size: sizeWord(a!.order.size) })}
                  </em>
                )}
              </button>
            </li>
          )
        })}
      </ul>
      {hidden > 0 && (
        <button className="fold" aria-expanded={all} onClick={() => setAll(!all)}>
          {t('garment.big', { n: hidden })}
        </button>
      )}
      {group === 'Mine' && (
        <div className="mine">
          <p>{t('mine.hint')}</p>
          <button className="alt" onClick={onScan}>
            {t('mine.scan')}
          </button>
          {mine.map(g => (
            <button key={g.id} className="clear" onClick={() => onDrop(g.id)}>
              {t('mine.delete', { name: g.name })}
            </button>
          ))}
        </div>
      )}
    </>
  )
}

/** A number box that accepts free typing, and applies the value when you leave it or press Enter. */
function Field({
  id,
  label,
  pc,
  value,
  min,
  max,
  unit,
  locked,
  onSet,
}: {
  id: string
  label: string
  /** Scanned patterns are resized in percent, whichever unit is showing. */
  pc: boolean
  value: number
  min: number
  max: number
  unit: Unit
  locked: boolean
  onSet: (v: number) => void
}) {
  if (pc) unit = 'in'
  const [text, setText] = useState(show(value, unit))
  useEffect(() => setText(show(value, unit)), [value, unit])
  const step = pc ? 2 : unit === 'in' ? 0.5 : 1 / 2.54,
    clamp = (v: number) => Math.max(min, Math.min(max, v))
  const apply = () => {
    const n = parseFloat(text)
    if (Number.isFinite(n) && text !== show(value, unit)) {
      const v = clamp(unit === 'in' ? n : n / 2.54)
      setText(show(v, unit))
      onSet(v)
    } else setText(show(value, unit))
  }
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <button
        aria-label={t('field.less', { field: label })}
        disabled={locked || value <= min}
        onClick={() => onSet(clamp(value - step))}
      >
        −
      </button>
      <input
        id={id}
        inputMode="decimal"
        value={text}
        disabled={locked}
        onChange={e => setText(e.target.value)}
        onBlur={apply}
        onKeyDown={e => {
          if (e.key === 'Enter') apply()
        }}
      />
      <button
        aria-label={t('field.more', { field: label })}
        disabled={locked || value >= max}
        onClick={() => onSet(clamp(value + step))}
      >
        +
      </button>
    </div>
  )
}

/** What can be done when something is too big. Shared by the Size and Layout steps. */
export type Ways = {
  /** The biggest smaller size that fits. null: none does. undefined: still checking. */
  smaller: string | null | undefined
  onSmaller: (size: string) => void
  onOther: () => void
  onNew: () => void
}
type SheetProps = {
  order: Order
  /** null when the cloth is chosen after the size. */
  cloth: Cloth | null
  /** Whether each standard size fits, and whether these exact measurements do. undefined: still checking. */
  sizes: Record<string, Answer | null | undefined>
  result: Answer | null | undefined
  /** Metres to buy, for new cloth. */
  metres: number
  ways: Ways
  placed: boolean
  book: Book
  onSize: (m: Measures, size: string, who?: string) => void
  onKeep: (who: string) => void
  onForget: (who: string) => void
  /** Whether at least one piece fits. When none does, there is nothing to place. */
  some: boolean
  onAnyway: () => void
  onGarment: () => void
  onRemove: () => void
}
/** The Size step: standard sizes first, exact measurements for those who want them. */
export function SizeSheet({
  order,
  cloth,
  sizes,
  result,
  metres,
  ways,
  placed,
  book,
  onSize,
  onKeep,
  onForget,
  some,
  onAnyway,
  onGarment,
  onRemove,
}: SheetProps) {
  const { unit } = useSettings()
  const g = garment(order.garment),
    [who, setWho] = useState(order.who),
    [more, setMore] = useState(!order.size)
  useEffect(() => setWho(order.who), [order.id, order.who])
  const known = Object.keys(book).filter(n => book[n][g.id]),
    name = who.trim()
  return (
    <div className="sheet">
      <div className="title">
        <GarmentIcon id={g.id} />
        <h2>{fullName(g.id)}</h2>
      </div>
      <div className="chips sizes" role="group" aria-label={t('size.title')}>
        {Object.keys(g.sizes).map(s => {
          const a = sizes[s]
          return (
            <button key={s} aria-pressed={order.size === s} onClick={() => onSize(sizeOf(g, s), s, '')}>
              {sizeWord(s)}
              {cloth && !cloth.roll && a !== undefined && (
                <span className="chipmark">
                  {a?.whole ? <Tick /> : <Cross />}
                  <span className="unseen">{t(a?.whole ? 'fit.yes' : 'fit.big')}</span>
                </span>
              )}
            </button>
          )
        })}
      </div>
      {known.length > 0 && (
        <div className="known">
          <span>{t('size.customers')}</span>
          {known.map(n => (
            <span key={n} className="cust">
              <button aria-pressed={order.who === n} onClick={() => onSize(book[n][g.id], '', n)}>
                {n}
              </button>
              <button aria-label={t('size.forget', { who: n })} title={t('delete')} onClick={() => onForget(n)}>
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="result" role="status">
        {!cloth ? (
          <p>{t('size.nocloth')}</p>
        ) : result === undefined ? (
          <Stitching>{t('size.checking')}</Stitching>
        ) : result?.whole ? (
          <p className="yes">
            <Tick />
            <b>{t('fit.yes')}</b>
            {cloth.roll && <span>{t('size.buy', { m: metres.toFixed(2) })}</span>}
          </p>
        ) : (
          <p className="no">
            <Cross />
            <b>{t('fit.big')}</b>
          </p>
        )}
      </div>
      {cloth && result !== undefined && !result?.whole && (
        <div className="waysout">
          <WaysOut {...ways} roll={cloth.roll} bar>
            <button className="alt" onClick={some ? onAnyway : onGarment}>
              {t(some ? 'way.anyway' : 'way.garment')}
            </button>
          </WaysOut>
        </div>
      )}
      <button className="fold" aria-expanded={more} aria-controls="measures" onClick={() => setMore(!more)}>
        {t('size.change')}
      </button>
      <div id="measures" hidden={!more}>
        <div className="units">
          <span>
            {order.size ? t('size.standard') : order.who ? t('size.of', { who: order.who }) : t('size.custom')}
          </span>
          <UnitSwitch />
        </div>
        <div className="fields">
          {g.fields.map(([k, label, min, max]) => (
            <Field
              key={order.id + k}
              id={`m-${k}`}
              label={fieldName(label)}
              pc={label.endsWith('%')}
              value={order.m[k]}
              min={min}
              max={max}
              unit={unit}
              locked={false}
              onSet={v => onSize({ ...order.m, [k]: v }, '')}
            />
          ))}
        </div>
        <p className="tip">
          {t(g.group === 'Mine' ? 'size.tip.mine' : g.group === 'Bags' ? 'size.tip.bag' : 'size.tip', {
            seam: long(SEAM * 2.54),
          })}
        </p>
        <form
          onSubmit={e => {
            e.preventDefault()
            if (name) onKeep(name)
          }}
        >
          <label htmlFor="who">{t('size.keep')}</label>
          <div className="row">
            <input id="who" value={who} maxLength={30} placeholder={t('name')} onChange={e => setWho(e.target.value)} />
            <button disabled={!name}>{t('save')}</button>
          </div>
        </form>
      </div>
      {placed && (
        <button className="remove" onClick={onRemove}>
          {t('size.remove')}
        </button>
      )}
    </div>
  )
}
/** One way out in plain sight, and the others behind "Other ways". */
export function WaysOut({
  smaller,
  onSmaller,
  onOther,
  onNew,
  roll,
  bar = false,
  children,
}: Ways & {
  roll: boolean
  /** The button at the bottom of the screen already offers a smaller size, or else new cloth. */
  bar?: boolean
  children: React.ReactNode
}) {
  const other = (
      <button className="alt" onClick={onOther}>
        {t(roll ? 'way.wider' : 'way.other')}
      </button>
    ),
    // With no smaller size, this is the best way out, unless the bottom button already is.
    lead = smaller === null && !(bar && roll)
  return (
    <>
      {smaller === undefined && <Stitching>{t('way.checking')}</Stitching>}
      {smaller && !bar && (
        <button className="alt" onClick={() => onSmaller(smaller)}>
          {t('way.smaller', { size: sizeWord(smaller) })}
        </button>
      )}
      {lead && other}
      <details className="byhand">
        <summary>{t('way.more')}</summary>
        <div className="toobig">
          {smaller && other}
          {!roll && !(bar && !smaller) && (
            <button className="alt" onClick={onNew}>
              {t('way.new')}
            </button>
          )}
          {children}
        </div>
      </details>
    </>
  )
}
