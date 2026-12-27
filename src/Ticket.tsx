import { PointerEvent, useState } from 'react'
import { Cross, Tick } from './art'
import { Board, Cloth, Piece, WIDTHS, partOf, partsOf } from './data'
import { bounds, toPath } from './geometry'
import { Status } from './layout'
import { Stitching, Ways, WaysOut } from './Drawer'
import { t, tn } from './i18n'
import { Sheet } from './Sheet'
import { nameOf, sizeOfOrder } from './words'

export type Stage = 'plan' | 'thinking' | 'cutting' | 'cut'
/** Why a garment isn't all on the cloth, and what can be done about it. */
export type Trouble = Ways & {
  /** The garment does fit; some of its pieces were just taken off. undefined: still checking. */
  fits: boolean | undefined
  onPutBack: () => void
  onRemove: () => void
}
type Props = {
  cloth: Cloth
  board: Board
  stage: Stage
  /** Length to buy, and what straight rows would need, in metres. Zero for a scrap. */
  metres: number
  rowsNeed: number
  /** Percentage of the cloth used. */
  used: number
  waiting: Piece[]
  bad: number
  offGrain: number
  upside: number
  status: Record<string, Status>
  /** True for a scrap the tailor scanned, which can be deleted. */
  mine: boolean
  /** A piece is being dragged out of the ticket. */
  away: boolean
  troubleOf: (order: string) => Trouble
  onEdit: (order: string) => void
  onAdd: () => void
  onClear: () => void
  onWidth: (inches: number) => void
  onFacing: (oneWay: boolean) => void
  onGrab: (e: PointerEvent, p: Piece) => void
  onPlace: (p: Piece) => void
  onPrint: () => void
  onDelete: () => void
}
const PRICE = 'offcut-price'

/** The yellow cutting ticket: what is being made, whether it fits, and what to do next. */
export default function Ticket(props: Props) {
  const { cloth, board, stage, metres, rowsNeed, used, waiting, bad, offGrain, upside, status, mine } = props
  const { orders, pieces } = board
  const plan = stage === 'plan'
  const box = bounds(cloth.poly)
  const [sure, setSure] = useState(false)
  const [price, setPrice] = useState(() => {
    try {
      return localStorage.getItem(PRICE) ?? ''
    } catch {
      return ''
    }
  })
  const saved = Math.round((rowsNeed - metres) * 100) / 100
  const rate = parseFloat(price)
  return (
    <Sheet
      label={t('cut.title')}
      open={waiting.length > 0}
      away={props.away}
      line={
        <>
          {waiting.length > 0 ? <Cross /> : orders.length > 0 && !bad && <Tick />}
          <b>{orders.length ? orders.map(nameOf).join(', ') : t('ticket.none')}</b>
          {orders.length > 0 &&
            ` ${cloth.roll ? t('ticket.metres', { m: metres.toFixed(2) }) : t('ticket.used', { p: used })}`}
        </>
      }
    >
      <h2>Cutting ticket</h2>
      {cloth.roll ? (
        <>
          <div className="widths" role="group" aria-label="Cloth width in inches">
            {WIDTHS.map(w => (
              <button key={w} aria-pressed={w === board.width} disabled={!plan} onClick={() => props.onWidth(w)}>
                {w}″
              </button>
            ))}
            <span>wide</span>
          </div>
          <b className="pct">
            {metres.toFixed(2)}
            <small> m</small>
          </b>
          <p>{metres ? `to buy, ${used}% of it used` : 'to buy so far'}</p>
          {metres > 0 && !waiting.length && !bad && rowsNeed > 0 && (
            <div className="versus">
              <div>
                <i style={{ width: `${(rowsNeed / Math.max(rowsNeed, metres)) * 100}%` }} />
                <span>Simple rows {rowsNeed.toFixed(2)} m</span>
              </div>
              <div>
                <i className="ours" style={{ width: `${(metres / Math.max(rowsNeed, metres)) * 100}%` }} />
                <span>This layout {metres.toFixed(2)} m</span>
              </div>
              <p>
                {saved > 0 ? (
                  <b>
                    Saves {saved.toFixed(2)} m
                    {rate > 0 ? `, about ₹${Math.round(saved * rate).toLocaleString('en-IN')}` : ''}
                  </b>
                ) : (
                  'No saving yet. Try Arrange for me.'
                )}
              </p>
              <label className="price">
                Cloth price, ₹ a metre
                <input
                  inputMode="numeric"
                  value={price}
                  maxLength={6}
                  placeholder="200"
                  onChange={e => {
                    const v = e.target.value.replace(/[^\d.]/g, '')
                    setPrice(v)
                    try {
                      localStorage.setItem(PRICE, v)
                    } catch {
                      /* not remembered */
                    }
                  }}
                />
              </label>
            </div>
          )}
        </>
      ) : (
        <>
          <p>
            {cloth.name}, {Math.round(box.x1 - box.x0)} × {Math.round(box.y1 - box.y0)} cm
          </p>
          <b className="pct">{used}%</b>
          <p>of this scrap used</p>
        </>
      )}
      <ul>
        {orders.length ? (
          orders.map(o => {
            const mine = pieces.filter(p => p.order === o.id),
              off = mine.filter(p => waiting.includes(p)),
              wrong = mine.filter(p => p.on && status[p.id] && status[p.id] !== 'ok').length,
              n = partsOf(o).reduce((t, p) => t + p.qty, 0)
            return (
              <li key={o.id}>
                <button className="job" disabled={!plan} onClick={() => props.onEdit(o.id)}>
                  <b>{nameOf(o)}</b>
                  <span>
                    {sizeOfOrder(o)}
                    <u>{t('ticket.change')}</u>
                  </span>
                </button>
                {off.length ? (
                  <TooBig
                    off={off}
                    {...{ board, plan, roll: cloth.roll }}
                    trouble={props.troubleOf(o.id)}
                    onGrab={props.onGrab}
                    onPlace={props.onPlace}
                  />
                ) : wrong ? (
                  <p className="warn">{tn('ticket.wrong', wrong)}</p>
                ) : (
                  <p className="fitsline">
                    <Tick /> {tn('ticket.allfit', n)}
                  </p>
                )}
              </li>
            )
          })
        ) : (
          <li>{t('ticket.none')}</li>
        )}
      </ul>
      <button className="alt add" disabled={!plan} onClick={props.onAdd}>
        {t(orders.length ? 'layout.add' : 'layout.first')}
      </button>
      <label className="facing">
        <input
          type="checkbox"
          checked={!!board.oneWay}
          disabled={!plan}
          onChange={e => props.onFacing(e.target.checked)}
        />
        Print has a right way up
      </label>
      {upside > 0 && (
        <p className="warn">
          {upside} {upside === 1 ? 'piece is' : 'pieces are'} not facing the way of the print
        </p>
      )}
      {offGrain > 0 && (
        <p className="warn">
          {offGrain} {offGrain === 1 ? 'piece is' : 'pieces are'} off the grain and may hang badly
        </p>
      )}
      {orders.length > 0 && (
        <button className="alt print" disabled={!plan} onClick={props.onPrint}>
          {t('print.title')}
        </button>
      )}
      {orders.length > 0 && plan && (
        <button className="clear" onClick={props.onClear}>
          {t('garment.clear')}
        </button>
      )}
      <p className="draftnote">{t('draft')}</p>
      {mine &&
        plan &&
        (sure ? (
          <div className="sure">
            <span>Delete this scrap?</span>
            <button onClick={props.onDelete}>Delete</button>
            <button onClick={() => setSure(false)}>Keep</button>
          </div>
        ) : (
          <button className="clear" onClick={() => setSure(true)}>
            Delete this scrap
          </button>
        ))}
    </Sheet>
  )
}

/** "Too big for this cloth", what to do about it, and the loose pieces for those who want to try by hand. */
function TooBig({
  off,
  board,
  plan,
  roll,
  trouble,
  onGrab,
  onPlace,
}: {
  off: Piece[]
  board: Board
  plan: boolean
  roll: boolean
  trouble: Trouble
  onGrab: Props['onGrab']
  onPlace: Props['onPlace']
}) {
  const { orders } = board
  return (
    <div className="toobig">
      {trouble.fits === undefined ? (
        <Stitching>{t('size.checking')}</Stitching>
      ) : trouble.fits ? (
        <>
          <p className="warn">{tn('ticket.off', off.length)}</p>
          <button className="alt" disabled={!plan} onClick={trouble.onPutBack}>
            {t('ticket.putback')}
          </button>
        </>
      ) : (
        <>
          <p className="warn">
            <Cross /> {t('fit.big')}
          </p>
          <WaysOut {...trouble} roll={roll} />
          <button className="alt" disabled={!plan} onClick={trouble.onRemove}>
            {t('way.remove')}
          </button>
        </>
      )}
      <details className="byhand">
        <summary>{t('ticket.byhand')}</summary>
        <p>{t('ticket.byhand.how')}</p>
        <div className="waits">
          {off.map(p => (
            <button
              key={p.id}
              disabled={!plan}
              onPointerDown={e => onGrab(e, p)}
              // Taps and drags are handled by the table. This is for the keyboard.
              onClick={e => {
                if (e.detail === 0) onPlace(p)
              }}
            >
              <svg
                viewBox={(() => {
                  const b = bounds(partOf(p, orders).poly),
                    k = Math.max(b.x1, b.y1) + 3
                  return `${-k} ${-k} ${k * 2} ${k * 2}`
                })()}
              >
                <path
                  className="paper"
                  d={toPath(partOf(p, orders).poly)}
                  transform={p.flip ? 'scale(-1 1)' : undefined}
                />
              </svg>
              {partOf(p, orders).name}
            </button>
          ))}
        </div>
      </details>
    </div>
  )
}
