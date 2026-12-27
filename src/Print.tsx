import { useEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { Fabrics } from './art'
import { Board, Cloth, partOf } from './data'
import { t, tn } from './i18n'
import { only, wholeIds } from './jobs'
import { announce } from './toast'
import { Pt, bounds, innerPoint, toPath } from './geometry'
import { shapes, toBuy } from './layout'
import { clothPath } from './Stash'
import { prepareSaving, raster, saveFile } from './save'
import {
  TILE,
  foldOf,
  makeBook,
  orderName,
  orderSize,
  patternPdf,
  planPdf,
  planRows,
  unfolded,
  worldOf,
  move,
} from './sheets'

type View = 'pattern' | 'plan' | 'after'
const TITLES: Record<View, string> = { pattern: 'Full-size pattern', plan: 'Cutting plan', after: 'Before and after' }
type Props = {
  board: Board
  cloth: Cloth
  /** Unfinished garments being cut anyway, which start ticked too. */
  cut: string[]
  onClose: () => void
}
export default function Print({ board: full, cloth, cut, onClose }: Props) {
  // Garments that don't fit start unticked. Everything on this screen follows the ticks.
  const whole = useMemo(() => wholeIds(full.orders, full.pieces, cloth), [full, cloth]),
    [ticked, setTicked] = useState(() => new Set([...whole, ...cut])),
    board = useMemo(() => only(full, ticked), [full, ticked])
  const { orders, pieces } = board,
    laid = useMemo(() => shapes(pieces, orders), [pieces, orders])
  const [view, setView] = useState<View>('pattern'),
    [folds, setFolds] = useState(true),
    [note, write] = useState(''),
    [busy, setBusy] = useState(false),
    [split, setSplit] = useState(50)
  const setNote = (s: string) => {
    write(s)
    announce(s)
  }
  const book = useMemo(() => makeBook(orders, folds), [folds, orders]),
    rows = useMemo(() => planRows(pieces, orders, cloth), [pieces, orders, cloth])
  const names = orders.map(orderName),
    title = names.length > 2 ? `${names.length} garments` : names.join(' and ')
  const main = useRef<SVGSVGElement>(null),
    before = useRef<SVGSVGElement>(null),
    after = useRef<SVGSVGElement>(null),
    head = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    prepareSaving()
    head.current?.focus()
  }, [])
  // Pages drop onto the mat one after another.
  useEffect(() => {
    if (view !== 'pattern' || !main.current) return
    const t = gsap.from(main.current.querySelectorAll('.a4'), {
      y: -30,
      opacity: 0,
      duration: 0.3,
      ease: 'power2.out',
      stagger: Math.min(0.05, 0.9 / book.tiles.length),
    })
    return () => {
      t.progress(1).kill()
    }
  }, [view, book])

  const metres = cloth.roll ? toBuy(laid, cloth) : 0,
    edge = cloth.roll ? null : (cloth.edge ?? cloth.poly),
    W = cloth.roll ? Math.max(20, metres * 100) : 0,
    H = cloth.roll ? bounds(cloth.poly).y1 : 0
  const clothD = edge ? clothPath(cloth) : `M0 0H${W}V${H}H0Z`,
    cb = edge ? bounds(edge) : { x0: 0, y0: 0, x1: W, y1: H },
    u = Math.max(cb.x1 - cb.x0, (cb.y1 - cb.y0) * 1.3) / 100
  const box = `${cb.x0 - 4 * u} ${cb.y0 - 5 * u} ${cb.x1 - cb.x0 + 9 * u} ${cb.y1 - cb.y0 + 10 * u}`,
    vw = cb.x1 - cb.x0 + 9 * u,
    vh = cb.y1 - cb.y0 + 10 * u
  const area = laid.reduce((t, s) => t + partOf(s.piece, orders).area, 0),
    used = Math.round((area / (cloth.roll ? W * H : cloth.area)) * 100)
  const G = 0.06,
    tw = TILE.w * (1 + G),
    th = TILE.h * (1 + G)

  const save = async () => {
    setBusy(true)
    setNote('Preparing your file')
    try {
      const pdf = (b: Uint8Array<ArrayBuffer>) => new Blob([b], { type: 'application/pdf' })
      setNote(
        view === 'pattern'
          ? await saveFile(`Offcut ${title} full-size pattern`, 'pdf', pdf(patternPdf(book, title, raster)))
          : view === 'plan'
            ? await saveFile(`Offcut ${title} cutting plan`, 'pdf', pdf(planPdf(pieces, orders, cloth, title, raster)))
            : await saveFile(`Offcut ${title} before and after`, 'png', await picture()),
      )
    } catch {
      setNote('Something went wrong making the file. Please try again.')
    } finally {
      setBusy(false)
    }
  }
  /** Draws both views side by side, or stacked for a long roll, as one picture. */
  const picture = async (): Promise<Blob> => {
    await document.fonts.ready
    const load = async (s: SVGSVGElement) => {
      const c = s.cloneNode(true) as SVGSVGElement
      c.removeAttribute('style')
      c.removeAttribute('class')
      c.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
      c.setAttribute('width', String(Math.round(pw * 1.5)))
      c.setAttribute('height', String(Math.round(ph * 1.5)))
      const im = new Image()
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(c))
      await im.decode()
      return im
    }
    const wide = vw / vh > 1.7,
      pw = wide ? 1360 : 700,
      ph = (pw * vh) / vw,
      w = 1600,
      h = Math.round(wide ? ph * 2 + 420 : ph + 380),
      c = document.createElement('canvas')
    c.width = w
    c.height = h
    const x = c.getContext('2d')!
    x.fillStyle = '#0d5a48'
    x.fillRect(0, 0, w, h)
    x.strokeStyle = '#2b7a66'
    x.beginPath()
    for (let i = 60; i < w; i += 60) {
      x.moveTo(i + 0.5, 0)
      x.lineTo(i + 0.5, h)
    }
    for (let i = 60; i < h; i += 60) {
      x.moveTo(0, i + 0.5)
      x.lineTo(w, i + 0.5)
    }
    x.stroke()
    x.fillStyle = '#ffc9d6'
    x.fillRect(0, 0, w, 130)
    x.fillStyle = '#17231f'
    x.font = '64px Shrikhand, serif'
    x.fillText('Offcut', 60, 88)
    x.font = '700 32px Mukta, sans-serif'
    x.textAlign = 'right'
    x.fillText(title, w - 60, 80)
    x.textAlign = 'left'
    const spots: Pt[] = wide
        ? [
            [120, 200],
            [120, 200 + ph + 60],
          ]
        : [
            [70, 200],
            [830, 200],
          ],
      ims = [await load(before.current!), await load(after.current!)]
    ims.forEach((im, i) => {
      x.fillStyle = '#fff'
      x.font = '700 32px Mukta, sans-serif'
      x.fillText(i ? 'After' : 'Before', spots[i][0], spots[i][1] - 8)
      x.drawImage(im, spots[i][0], spots[i][1], pw, ph)
    })
    x.fillStyle = '#ffd02e'
    x.fillRect(0, h - 100, w, 100)
    x.fillStyle = '#17231f'
    x.font = '700 36px Mukta, sans-serif'
    x.fillText(
      cloth.roll
        ? `${metres.toFixed(2)} m of cloth, ${used}% used`
        : `${used}% of this scrap used, ${laid.length} pieces cut`,
      60,
      h - 38,
    )
    return new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('no picture'))), 'image/png'))
  }
  const clothPic = (
    <>
      <path d={clothD} fillRule="evenodd" fill="#062d25" transform={`translate(${1.2 * u} ${1.7 * u})`} />
      <path d={clothD} fillRule="evenodd" fill={`url(#${cloth.fabric})`} />
    </>
  )
  return (
    <div className="scan">
      <header>
        <h1 className="logo">Offcut</h1>
        <b className="ptitle">Print and save</b>
        <button className="quit" onClick={onClose}>
          Back to the table
        </button>
      </header>
      <aside className="guide">
        <h2 ref={head} tabIndex={-1}>
          {TITLES[view]}
        </h2>
        <div className="chips col" role="group" aria-label="What to make">
          {(Object.keys(TITLES) as View[]).map(v => (
            <button
              key={v}
              aria-pressed={v === view}
              onClick={() => {
                setView(v)
                setNote('')
              }}
            >
              {TITLES[v]}
            </button>
          ))}
        </div>
        <fieldset className="ticks">
          <legend className="lab">{t('print.which')}</legend>
          {full.orders.map(o => (
            <label key={o.id} className="tick">
              <input
                type="checkbox"
                checked={ticked.has(o.id)}
                onChange={e => {
                  const next = new Set(ticked)
                  if (e.target.checked) next.add(o.id)
                  else next.delete(o.id)
                  setTicked(next)
                  write('')
                }}
              />
              <span>
                {orderName(o)}, {orderSize(o)}
                {!whole.has(o.id) && <small>{t('print.nofit')}</small>}
              </span>
            </label>
          ))}
        </fieldset>
        {view === 'pattern' && (
          <>
            <p>Real-size paper patterns on ordinary A4 sheets. Tape the pages together and cut them out.</p>
            <p>
              <b className="dims" role="status">
                {tn('print.pages', orders.length ? book.tiles.length + 1 : 0)}
              </b>
            </p>
            <p className="fine">
              Includes 1 page of instructions. Each different piece is printed once, marked with how many to cut.
            </p>
            <label className="tick">
              <input type="checkbox" checked={folds} onChange={e => setFolds(e.target.checked)} />
              Print even pieces as halves on a fold, to save paper
            </label>
            <p className="fine">
              <b>Print at 100%, not "Fit to page".</b> Then measure the 5 cm square on the first page before cutting.
            </p>
          </>
        )}
        {view === 'plan' && (
          <>
            <p>
              No big printing needed. It shows the layout, with how far each piece sits from the edges, so you can chalk
              it straight onto the cloth.
            </p>
            <p className="fine">
              {rows.length} pieces, on {Math.ceil(rows.length / 20) + 1} A4 pages. The full table is in the file.
            </p>
            <div className="plantable">
              <table>
                <thead>
                  <tr>
                    <th>No.</th>
                    <th>Piece</th>
                    <th>{cloth.roll ? 'Cut end' : 'Left'}</th>
                    <th>Top</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(r => (
                    <tr key={r.no}>
                      <td>{r.no}</td>
                      <td>{r.piece}</td>
                      <td>{Math.max(0, r.x).toFixed(1)}</td>
                      <td>{Math.max(0, r.y).toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="fine">Distances in cm.</p>
          </>
        )}
        {view === 'after' && (
          <>
            <p>Slide to see the cloth become pieces. Save the picture for a customer or your portfolio.</p>
            <label className="lab" htmlFor="split">
              Before and after
            </label>
            <input
              id="split"
              className="split"
              type="range"
              min="0"
              max="100"
              value={split}
              onChange={e => setSplit(+e.target.value)}
            />
          </>
        )}
        <button className="go" disabled={busy || !orders.length || (view !== 'pattern' && !laid.length)} onClick={save}>
          {busy ? 'Preparing' : view === 'after' ? 'Save the picture' : 'Save the PDF'}
        </button>
        {!orders.length ? (
          <p className="fine">{t('print.none')}</p>
        ) : (
          view !== 'pattern' && !laid.length && <p className="fine">Nothing is on the cloth yet.</p>
        )}
      </aside>
      <main>
        {view === 'pattern' && (
          <svg
            ref={main}
            className="photo"
            viewBox={`-1 -1 ${Math.max(1, book.cols) * tw + 2} ${Math.max(1, book.rows) * th + 2}`}
            role="img"
            aria-label={`${book.tiles.length} pages with the pattern spread across them`}
          >
            {book.tiles.map(t => {
              const x = t.col * TILE.w,
                y = t.row * TILE.h
              return (
                <g key={t.label} className="a4">
                  <g transform={`translate(${t.col * tw} ${t.row * th})`}>
                    <rect x=".5" y=".7" width={TILE.w} height={TILE.h} fill="#062d25" />
                    <svg width={TILE.w} height={TILE.h} viewBox={`${x} ${y} ${TILE.w} ${TILE.h}`} overflow="hidden">
                      <rect x={x} y={y} width={TILE.w} height={TILE.h} fill="#fff" />
                      <text
                        x={x + TILE.w / 2}
                        y={y + TILE.h / 2 + 2.4}
                        fontSize="7"
                        fontWeight="700"
                        textAnchor="middle"
                        fill="#e9dfe2"
                      >
                        {t.label}
                      </text>
                      {book.sheets.map(s => (
                        <g key={s.id}>
                          <path d={toPath(worldOf(s))} fill="#fff0e6" fillOpacity=".6" />
                          <path
                            d={
                              'M' +
                              move(s, unfolded(s.poly, s.fold))
                                .map(p => p.join(' '))
                                .join('L') +
                              (s.fold ? '' : 'Z')
                            }
                            fill="none"
                            stroke="#17231f"
                            strokeWidth=".28"
                          />
                          <path
                            d={toPath(move(s, s.stitch))}
                            fill="none"
                            stroke="#b98f7d"
                            strokeWidth=".12"
                            strokeDasharray=".6 .4"
                          />
                          {s.fold && (
                            <path
                              d={
                                'M' +
                                foldOf(s)
                                  .map(p => p.join(' '))
                                  .join('L')
                              }
                              stroke="#e5386d"
                              strokeWidth=".45"
                              strokeDasharray="1.6 .6"
                            />
                          )}
                        </g>
                      ))}
                    </svg>
                  </g>
                </g>
              )
            })}
            {book.sheets.map(s => {
              const m = innerPoint(worldOf(s)),
                b = bounds(worldOf(s))
              return (
                b.x1 - b.x0 > s.name.length * 1.3 &&
                b.y1 - b.y0 > 4 && (
                  <text
                    key={s.id}
                    x={m[0] * (1 + G)}
                    y={m[1] * (1 + G) + 0.8}
                    fontSize="2.4"
                    fontWeight="700"
                    textAnchor="middle"
                    fill="#17231f"
                    stroke="#fff0e6"
                    strokeWidth=".5"
                    paintOrder="stroke"
                  >
                    {s.name}
                  </text>
                )
              )
            })}
          </svg>
        )}
        {view === 'plan' && (
          <svg className="photo" viewBox={box} role="img" aria-label="Numbered cutting plan">
            <Fabrics cloths={[cloth]} />
            {clothPic}
            {rows.map(r => (
              <g key={r.no}>
                <path d={toPath(r.o)} fill="#fff0e6" stroke="#17231f" strokeWidth={0.35 * u} />
                <text
                  x={r.mid[0]}
                  y={r.mid[1] + 1.4 * u}
                  fontSize={Math.min(4 * u, Math.min(r.w, r.h) * 0.7)}
                  fontWeight="700"
                  textAnchor="middle"
                  fill="#c81f55"
                >
                  {r.no}
                </text>
              </g>
            ))}
          </svg>
        )}
        {view === 'after' && (
          <div className="ba">
            <svg
              ref={before}
              className="photo"
              viewBox={box}
              style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
              role="img"
              aria-label="Before: the uncut cloth"
            >
              <Fabrics cloths={[cloth]} />
              {clothPic}
            </svg>
            <svg
              ref={after}
              className="photo"
              viewBox={box}
              style={{ clipPath: `inset(0 0 0 ${split}%)` }}
              role="img"
              aria-label="After: the pieces cut out"
            >
              <Fabrics cloths={[cloth]} />
              {clothPic}
              {laid.map(s => (
                <path key={'h' + s.piece.id} d={toPath(s.o)} fill="#062d25" />
              ))}
              {laid.map(s => {
                const p = partOf(s.piece, orders),
                  t = `translate(${s.piece.x} ${s.piece.y}) rotate(${s.piece.rot}) scale(${s.piece.flip ? -1 : 1} 1)`
                return (
                  <g key={s.piece.id} transform={`translate(${1.3 * u} ${-2.2 * u})`}>
                    <path d={toPath(s.o)} fill={`url(#${cloth.fabric})`} stroke="#fff6f2" strokeWidth={0.5 * u} />
                    <path
                      d={toPath(p.stitch)}
                      transform={t}
                      fill="none"
                      stroke="#fff6f2"
                      strokeWidth={0.25 * u}
                      strokeDasharray={`${u} ${0.7 * u}`}
                    />
                  </g>
                )
              })}
            </svg>
            <i style={{ left: `${split}%` }} aria-hidden="true" />
          </div>
        )}
        <p className="say">{note}</p>
      </main>
    </div>
  )
}
