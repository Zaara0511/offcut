import { PointerEvent, useState } from 'react'
import { Board, Cloth, Piece, WIDTHS, partOf, partsOf } from './data'
import { bounds, toPath } from './geometry'
import { Status } from './layout'
import { missing, nameOf } from './words'

export type Stage = 'plan' | 'thinking' | 'cutting' | 'cut'
type Props = {
  cloth: Cloth
  board: Board
  stage: Stage
  open: string | null
  /** Length to buy, and what straight rows would need, in metres. Zero for a scrap. */
  metres: number
  rowsNeed: number
  /** Percentage of the cloth used. */
  used: number
  waiting: Piece[]
  fits: number
  bad: number
  offGrain: number
  upside: number
  status: Record<string, Status>
  /** True for a scrap the tailor scanned, which can be deleted. */
  mine: boolean
  onOpen: (order: string) => void
  onWidth: (inches: number) => void
  onFacing: (oneWay: boolean) => void
  onGrab: (e: PointerEvent, p: Piece) => void
  onPlace: (p: Piece) => void
  onNewCloth: () => void
  onCut: () => void
  onUncut: () => void
  onKeepLeft: () => void
  onPrint: () => void
  onDelete: () => void
}
const PRICE = 'offcut-price'

/** The yellow cutting ticket: what is being made, whether it fits, and what to do next. */
export default function Ticket(props: Props) {
  const { cloth, board, stage, open, metres, rowsNeed, used, waiting, fits, bad, offGrain, upside, status, mine } =
    props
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
    <aside className="ticket" aria-label="Cutting ticket">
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
                <button className="job" aria-pressed={o.id === open} onClick={() => props.onOpen(o.id)}>
                  <b>{nameOf(o)}</b>
                  <span>{o.size ? `Size ${o.size}` : o.who || 'Custom size'}</span>
                </button>
                {off.length ? (
                  <>
                    <p className="warn">No room for {missing(off, orders)}</p>
                    <div className="waits">
                      {off.map(p => (
                        <button
                          key={p.id}
                          disabled={!plan}
                          title="Drag onto the cloth"
                          onPointerDown={e => props.onGrab(e, p)}
                          onClick={e => {
                            if (e.detail === 0) props.onPlace(p)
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
                  </>
                ) : wrong ? (
                  <p className="warn">
                    {wrong} {wrong === 1 ? 'piece needs' : 'pieces need'} moving
                  </p>
                ) : (
                  <p>{n === 1 ? 'It fits' : n === 2 ? 'Both pieces fit' : `All ${n} pieces fit`}</p>
                )}
              </li>
            )
          })
        ) : (
          <li>No garment yet</li>
        )}
      </ul>
      {waiting.length > 0 && !cloth.roll && plan && (
        <p className="hint">Arrange for me looks much harder for a way to fit them.</p>
      )}
      {waiting.length > 0 && !cloth.roll && plan && (
        <button className="alt" onClick={props.onNewCloth}>
          Cut it from new cloth instead
        </button>
      )}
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
      {stage === 'cut' ? (
        <>
          <button className="go" onClick={props.onKeepLeft}>
            Save what's left
          </button>
          <p className="hint after">
            Do this once you've cut the real cloth.{' '}
            {mine ? 'The leftovers replace this scrap in your stash.' : 'The leftovers go into your stash.'}
          </p>
          <button className="alt" onClick={props.onUncut}>
            Put pieces back
          </button>
        </>
      ) : (
        <button className="go" disabled={!plan || !fits || bad > 0} onClick={props.onCut}>
          {stage === 'cutting' ? 'Cutting' : waiting.length ? 'Cut what fits' : 'Cut the cloth'}
        </button>
      )}
      {orders.length > 0 && (
        <button className="alt print" disabled={!plan && stage !== 'cut'} onClick={props.onPrint}>
          Print and save
        </button>
      )}
      <p className="draftnote">Draft patterns. Test on spare cloth before cutting a customer's fabric.</p>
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
    </aside>
  )
}
