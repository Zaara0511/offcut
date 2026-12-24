import { useEffect, useState } from 'react'
import { GarmentIcon } from './art'
import { Cloth, Order, partOf, partsOf } from './data'
import { Group, Measures, allGarments, garment, inWords, sizeOf } from './garments'
import { Shape } from './layout'
import { Idea, idea } from './recommend'
import { Book } from './store'

const GROUPS: Group[] = ['Women', 'Men', 'Kids', 'Bags', 'Mine']
export type Unit = 'in' | 'cm'
const show = (v: number, unit: Unit) => String(unit === 'in' ? Math.round(v * 4) / 4 : Math.round(v * 2.54 * 2) / 2)

type ListProps = {
  locked: boolean
  cloth: Cloth
  orders: Order[]
  laid: Shape[]
  onPick: (id: string, found?: Idea) => void
  onClear: () => void
  onScan?: () => void
  onDrop?: (id: string) => void
}
export function GarmentList({ locked, cloth, orders, laid, onPick, onClear, onScan, onDrop }: ListProps) {
  const [group, setGroup] = useState<Group>('Women')
  return (
    <>
      {!cloth.roll && <Ideas {...{ locked, cloth, orders, laid, onPick, onClear }} />}
      <h2>All garments</h2>
      <div className="tabs" role="group" aria-label="Who is it for">
        {GROUPS.map(g => (
          <button key={g} aria-pressed={g === group} onClick={() => setGroup(g)}>
            {g}
          </button>
        ))}
      </div>
      <div className="cards">
        {allGarments()
          .filter(g => g.group === group)
          .map(g => (
            <button key={g.id} disabled={locked} onClick={() => onPick(g.id)}>
              <GarmentIcon id={g.id} />
              <span>
                {g.name}
                {g.note && <small>{g.note}</small>}
                {group === 'Mine' && <small>{g.draft(sizeOf(g, g.start)).length} scanned</small>}
              </span>
            </button>
          ))}
      </div>
      {group === 'Mine' && (
        <div className="mine">
          <p>Use your own paper patterns. Photograph each piece beside a sheet of A4.</p>
          <button className="alt" disabled={locked} onClick={onScan}>
            Scan a paper pattern
          </button>
          {allGarments()
            .filter(g => g.group === 'Mine')
            .map(g => (
              <button key={g.id} className="clear" disabled={locked} onClick={() => onDrop?.(g.id)}>
                Delete {g.name}
              </button>
            ))}
        </div>
      )}
    </>
  )
}

const fullName = (id: string) => {
  const g = garment(id)
  return g.group === 'Women' || g.group === 'Men' ? `${g.group}'s ${inWords(g)}` : g.name
}
/** Tries every garment in every standard size on the free cloth, one garment at a time so the page stays quick. */
function Ideas({ locked, cloth, orders, laid, onPick, onClear }: ListProps) {
  // Remembers which layout the answer belongs to, so an old answer is never shown for a new cloth.
  const [answer, setAnswer] = useState<{ laid: Shape[]; cloth: Cloth; found: Idea[] } | null>(null)
  useEffect(() => {
    const every = allGarments()
    const got: Idea[] = []
    let i = 0,
      timer = 0
    const next = () => {
      const r = idea(every[i++], cloth, orders, laid)
      if (r) got.push(r)
      if (i < every.length) timer = window.setTimeout(next)
      else setAnswer({ laid, cloth, found: got })
    }
    timer = window.setTimeout(next, 30)
    return () => clearTimeout(timer)
  }, [cloth, orders, laid])
  const busy = answer?.laid !== laid || answer?.cloth !== cloth
  const found = busy ? [] : answer!.found
  const whole = found.filter(f => f.whole).sort((a, b) => size(b) - size(a)),
    near = found.filter(f => !f.whole)
  return (
    <section className="ideas" aria-busy={busy}>
      <h2>{laid.length ? 'Space left can make' : 'This scrap can make'}</h2>
      {busy ? (
        <div className="stitching" role="status">
          <svg viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true">
            <path d="M2 6H198" />
          </svg>
          Trying every garment and size
        </div>
      ) : (
        <>
          {whole.length ? (
            <ul>
              {whole.map(f => (
                <li key={f.garment}>
                  <button disabled={locked} onClick={() => onPick(f.garment, f)}>
                    <GarmentIcon id={f.garment} />
                    <span>
                      <b>{fullName(f.garment)}</b>
                      <small>
                        {Object.keys(garment(f.garment).sizes)[0] === f.size ? 'Size' : 'Up to size'} {f.size},{' '}
                        {pieceCount(f)}
                      </small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>No whole item in a standard size. Try a smaller custom size, or cut single parts.</p>
          )}
          {near.length > 0 && (
            <>
              <h3>Nearly fits</h3>
              <ul className="near">
                {near.map(f => (
                  <li key={f.garment}>
                    <button disabled={locked} onClick={() => onPick(f.garment, f)}>
                      <span>
                        <b>{fullName(f.garment)}</b>
                        <small>
                          Size {f.size}, no room for{' '}
                          {f.missing.length > 1
                            ? `${f.missing.length} pieces`
                            : `1 ${partOf(f.missing[0], [f.order]).name.toLowerCase()}`}
                        </small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      {laid.length > 0 && (
        <button className="clear" disabled={locked} onClick={onClear}>
          Clear the cloth to check all of it
        </button>
      )}
    </section>
  )
}
const pieceCount = (f: Idea) => {
  const n = partsOf(f.order).reduce((t, p) => t + p.qty, 0)
  return n === 2 ? 'both pieces' : `all ${n} pieces`
}
const size = (f: Idea) => partsOf(f.order).reduce((t, p) => t + p.area * p.qty, 0)

/** A number box that accepts free typing, and applies the value when you leave it or press Enter. */
function Field({
  id,
  label,
  value,
  min,
  max,
  unit,
  locked,
  onSet,
}: {
  id: string
  label: string
  value: number
  min: number
  max: number
  unit: Unit
  locked: boolean
  onSet: (v: number) => void
}) {
  // Scanned patterns are resized in percent, whichever unit is showing.
  const pc = label.endsWith('%')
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
        aria-label={`${label} smaller`}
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
        aria-label={`${label} bigger`}
        disabled={locked || value >= max}
        onClick={() => onSet(clamp(value + step))}
      >
        +
      </button>
    </div>
  )
}

type SheetProps = {
  order: Order
  unit: Unit
  setUnit: (u: Unit) => void
  locked: boolean
  book: Book
  onSize: (m: Measures, size: string, who?: string) => void
  onKeep: (who: string) => void
  onForget: (who: string) => void
  onBack: () => void
  onRemove: () => void
}
export function SizeSheet({
  order,
  unit,
  setUnit,
  locked,
  book,
  onSize,
  onKeep,
  onForget,
  onBack,
  onRemove,
}: SheetProps) {
  const g = garment(order.garment),
    [who, setWho] = useState(order.who)
  useEffect(() => setWho(order.who), [order.id, order.who])
  const known = Object.keys(book).filter(n => book[n][g.id]),
    name = who.trim()
  return (
    <div className="sheet">
      <button className="back" onClick={onBack}>
        All garments
      </button>
      <div className="title">
        <GarmentIcon id={g.id} />
        <h2>{['Bags', 'Kids', 'Mine'].includes(g.group) ? g.name : `${g.group}'s ${inWords(g)}`}</h2>
      </div>
      <div className="chips" role="group" aria-label="Start from a size">
        {Object.keys(g.sizes).map(s => (
          <button key={s} disabled={locked} aria-pressed={order.size === s} onClick={() => onSize(sizeOf(g, s), s, '')}>
            {s}
          </button>
        ))}
      </div>
      <div className="units">
        <span>{order.size ? 'Standard size' : order.who ? `${order.who}'s size` : 'Custom size'}</span>
        <button
          onClick={() => setUnit(unit === 'in' ? 'cm' : 'in')}
          aria-label={`Showing ${unit === 'in' ? 'inches' : 'centimetres'}. Switch units.`}
        >
          <b className={unit === 'in' ? 'on' : ''}>inch</b>
          <b className={unit === 'cm' ? 'on' : ''}>cm</b>
        </button>
      </div>
      <div className="fields">
        {g.fields.map(([k, label, min, max]) => (
          <Field
            key={order.id + k}
            id={`m-${k}`}
            label={label}
            value={order.m[k]}
            min={min}
            max={max}
            unit={unit}
            locked={locked}
            onSet={v => onSize({ ...order.m, [k]: v }, '')}
          />
        ))}
      </div>
      <p className="tip">
        {g.group === 'Mine'
          ? 'Made bigger or smaller from your paper pattern. Seams grow and shrink with it.'
          : g.group === 'Bags'
            ? 'Finished sizes. A ½ inch seam is added for you.'
            : 'Body sizes. Ease and a ½ inch seam are added for you.'}
      </p>
      <form
        onSubmit={e => {
          e.preventDefault()
          if (name) onKeep(name)
        }}
      >
        <label htmlFor="who">Save for a customer</label>
        <div className="row">
          <input id="who" value={who} maxLength={30} placeholder="Name" onChange={e => setWho(e.target.value)} />
          <button disabled={!name || locked}>Save</button>
        </div>
      </form>
      {known.length > 0 && (
        <div className="known">
          <span>Saved sizes</span>
          {known.map(n => (
            <span key={n} className="cust">
              <button disabled={locked} onClick={() => onSize(book[n][g.id], '', n)}>
                {n}
              </button>
              <button aria-label={`Delete ${n} and all their saved sizes`} title="Delete" onClick={() => onForget(n)}>
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <button className="remove" disabled={locked} onClick={onRemove}>
        Remove this garment
      </button>
    </div>
  )
}
