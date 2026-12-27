import { useEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { Fabrics } from './art'
import { Board, Cloth, partOf } from './data'
import { t, tn } from './i18n'
import { inUnit, unitWord } from './units'
import { list } from './words'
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
const VIEWS: View[] = ['pattern', 'plan', 'after']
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
    title = names.length > 2 ? t('print.garments', { n: names.length }) : list(names)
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
    const tween = gsap.from(main.current.querySelectorAll('.a4'), {
      y: -30,
      opacity: 0,
      duration: 0.3,
      ease: 'power2.out',
      stagger: Math.min(0.05, 0.9 / book.tiles.length),
    })
    return () => {
      tween.progress(1).kill()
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
  const area = laid.reduce((n, s) => n + partOf(s.piece, orders).area, 0),
    used = Math.round((area / (cloth.roll ? W * H : cloth.area)) * 100)
  const G = 0.06,
    tw = TILE.w * (1 + G),
    th = TILE.h * (1 + G)

  const save = async () => {
    setBusy(true)
    setNote(t('print.preparing'))
    try {
      const pdf = (b: Uint8Array<ArrayBuffer>) => new Blob([b], { type: 'application/pdf' })
      setNote(
        view === 'pattern'
          ? await saveFile(t('file.pattern', { title }), 'pdf', pdf(patternPdf(book, title, raster)))
          : view === 'plan'
            ? await saveFile(t('file.plan', { title }), 'pdf', pdf(planPdf(pieces, orders, cloth, title, raster)))
            : await saveFile(t('file.after', { title }), 'png', await picture()),
      )
    } catch {
      setNote(t('print.wrong'))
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
      x.fillText(t(i ? 'print.afterword' : 'print.before'), spots[i][0], spots[i][1] - 8)
      x.drawImage(im, spots[i][0], spots[i][1], pw, ph)
    })
    x.fillStyle = '#ffd02e'
    x.fillRect(0, h - 100, w, 100)
    x.fillStyle = '#17231f'
    x.font = '700 36px Mukta, sans-serif'
    x.fillText(
      cloth.roll
        ? t('print.pic.roll', { m: metres.toFixed(2), p: used })
        : t('print.pic.scrap', { p: used, n: laid.length }),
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
        <b className="ptitle">{t('print.title')}</b>
        <button className="quit" onClick={onClose}>
          {t('back')}
        </button>
      </header>
      <aside className="guide">
        <h2 ref={head} tabIndex={-1}>
          {t(`print.${view}`)}
        </h2>
        <div className="chips col" role="group" aria-label={t('print.what')}>
          {VIEWS.map(v => (
            <button
              key={v}
              aria-pressed={v === view}
              onClick={() => {
                setView(v)
                setNote('')
              }}
            >
              {t(`print.${v}`)}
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
            <p>{t('print.pattern.how')}</p>
            <p>
              <b className="dims" role="status">
                {tn('print.pages', orders.length ? book.tiles.length + 1 : 0)}
              </b>
            </p>
            <p className="fine">{t('print.pattern.fine')}</p>
            <label className="tick">
              <input type="checkbox" checked={folds} onChange={e => setFolds(e.target.checked)} />
              {t('print.folds')}
            </label>
            <p className="fine">
              <b>{t('print.100')}</b> {t('print.square')}
            </p>
          </>
        )}
        {view === 'plan' && (
          <>
            <p>{t('print.plan.how')}</p>
            <p className="fine">{t('print.plan.fine', { n: rows.length, p: Math.ceil(rows.length / 20) + 1 })}</p>
            <div className="plantable">
              <table>
                <thead>
                  <tr>
                    <th>{t('print.no')}</th>
                    <th>{t('print.piece')}</th>
                    <th>{t(cloth.roll ? 'print.cutend' : 'print.left')}</th>
                    <th>{t('print.top')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(r => (
                    <tr key={r.no}>
                      <td>{r.no}</td>
                      <td>{r.piece}</td>
                      <td>{inUnit(Math.max(0, r.x))}</td>
                      <td>{inUnit(Math.max(0, r.y))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="fine">{t('print.distances', { unit: unitWord() })}</p>
          </>
        )}
        {view === 'after' && (
          <>
            <p>{t('print.after.how')}</p>
            <label className="lab" htmlFor="split">
              {t('print.after')}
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
          {t(busy ? 'print.busy' : view === 'after' ? 'print.savepic' : 'print.savepdf')}
        </button>
        {!orders.length ? (
          <p className="fine">{t('print.none')}</p>
        ) : (
          view !== 'pattern' && !laid.length && <p className="fine">{t('print.empty')}</p>
        )}
      </aside>
      <main>
        {view === 'pattern' && (
          <svg
            ref={main}
            className="photo"
            viewBox={`-1 -1 ${Math.max(1, book.cols) * tw + 2} ${Math.max(1, book.rows) * th + 2}`}
            role="img"
            aria-label={t('print.alt.pattern', { n: book.tiles.length })}
          >
            {book.tiles.map(tile => {
              const x = tile.col * TILE.w,
                y = tile.row * TILE.h
              return (
                <g key={tile.label} className="a4">
                  <g transform={`translate(${tile.col * tw} ${tile.row * th})`}>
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
                        {tile.label}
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
          <svg className="photo" viewBox={box} role="img" aria-label={t('print.alt.plan')}>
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
              aria-label={t('print.alt.before')}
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
              aria-label={t('print.alt.after')}
            >
              <Fabrics cloths={[cloth]} />
              {clothPic}
              {laid.map(s => (
                <path key={'h' + s.piece.id} d={toPath(s.o)} fill="#062d25" />
              ))}
              {laid.map(s => {
                const p = partOf(s.piece, orders),
                  turn = `translate(${s.piece.x} ${s.piece.y}) rotate(${s.piece.rot}) scale(${s.piece.flip ? -1 : 1} 1)`
                return (
                  <g key={s.piece.id} transform={`translate(${1.3 * u} ${-2.2 * u})`}>
                    <path d={toPath(s.o)} fill={`url(#${cloth.fabric})`} stroke="#fff6f2" strokeWidth={0.5 * u} />
                    <path
                      d={toPath(p.stitch)}
                      transform={turn}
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
