import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { newId } from './data'
import { Pt, bounds, centre, innerPoint, inside, toPath } from './geometry'
import { Flaw, MyPart, MyPattern, MyScrap } from './library'
import { Photo, flatten, locateSheet, mapper, openPhoto, traceCloth } from './photo'
import { t } from './i18n'
import { Listen } from './Listen'
import { useSettings } from './settings'
import { play } from './sound'
import { StepList } from './Steps'
import { announce } from './toast'
import { inUnit, long, size2, toCm as typed, unitWord } from './units'
import { Quad, longSideFirst, refineSheet, runsOff, sane, simplify, warpBetween } from './vision'
import scrapPhoto from './samples/scrap.jpg'
import patternPhoto from './samples/pattern.jpg'

const SHEETS = { a4: { name: 'scan.a4', w: 29.7, h: 21 }, card: { name: 'scan.card', w: 8.56, h: 5.398 } } as const
type Step = 'photo' | 'size' | 'trace' | 'finish'
const STEPS: Step[] = ['photo', 'size', 'trace', 'finish']
/** photo.ts explains problems in English. These are the same explanations in the chosen language. */
const wrong = (m: string) =>
  t(/could not be opened/.test(m) ? 'scan.err.open' : /too small/.test(m) ? 'scan.err.small' : 'scan.err.other')
type Tool = 'cloth' | 'table' | 'points'
export type ScanKind = 'scrap' | 'pattern'
type Props = {
  kind: ScanKind
  patterns: MyPattern[]
  busyIds: string[]
  onCancel: () => void
  onScrap: (s: MyScrap) => void
  onPattern: (p: MyPattern) => void
}
const spin = ([x, y]: Pt, deg: number): Pt => {
  const a = (deg * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a)
  return [x * c - y * s, x * s + y * c]
}

export default function Scan({ kind, patterns, busyIds, onCancel, onScrap, onPattern }: Props) {
  const { lang } = useSettings()
  const [step, setStep] = useState<Step>('photo'),
    [photo, setPhoto] = useState<Photo | null>(null),
    [busy, setBusy] = useState(''),
    [note, write] = useState('')
  const setNote = (s: string) => {
    write(s)
    if (s) announce(s)
  }
  const [sheet, setSheet] = useState<keyof typeof SHEETS>('a4'),
    [quad, setQuad] = useState<Quad | null>(null)
  const [taps, setTaps] = useState<{ cloth: Pt[]; table: Pt[] }>({ cloth: [], table: [] }),
    [tool, setTool] = useState<Tool>('cloth'),
    [edge, setEdge] = useState<Pt[] | null>(null),
    [pick, setPick] = useState(-1)
  const [rot, setRot] = useState(0),
    [scale, setScale] = useState(1),
    [tapeText, setTapeText] = useState(''),
    [flaws, setFlaws] = useState<Flaw[]>([]),
    [flawTool, setFlawTool] = useState<'' | 'stain' | 'hole'>(''),
    [flawPick, setFlawPick] = useState(-1)
  const [name, setName] = useState(''),
    [qty, setQty] = useState(1),
    [mirror, setMirror] = useState(false),
    [seam, setSeam] = useState(true),
    [into, setInto] = useState('new'),
    [set, setSet] = useState('')
  const [hot, setHot] = useState<Pt | null>(null),
    [px, setPx] = useState(1),
    [over, setOver] = useState(false)
  const svg = useRef<SVGSVGElement>(null),
    loupe = useRef<HTMLCanvasElement>(null),
    line = useRef<SVGPathElement>(null),
    head = useRef<HTMLHeadingElement>(null),
    job = useRef(0),
    sampled = useRef(false)

  useEffect(() => {
    head.current?.focus()
  }, [step])
  useEffect(() => setNote(''), [lang])
  // px = photo pixels per screen pixel, so handles stay finger-sized at any zoom.
  useLayoutEffect(() => {
    const el = svg.current
    if (!el || !photo) return
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect()
      // Nothing to measure while the page is still being laid out.
      if (r.width && r.height) setPx(Math.max(photo.w / r.width, photo.h / r.height))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [photo, step])

  // ---- Step 1: photo ----
  const open = async (src: Blob | string) => {
    const mine = ++job.current
    sampled.current = typeof src === 'string'
    setBusy(t('scan.looking'))
    setNote('')
    try {
      const p = await openPhoto(src),
        q = await locateSheet(p)
      if (mine !== job.current) return
      setPhoto(p)
      setSheet('a4')
      setEdge(null)
      setTaps({ cloth: [], table: [] })
      setTool('cloth')
      setRot(0)
      setScale(1)
      setTapeText('')
      setFlaws([])
      setQuad(
        q ??
          longSideFirst([
            [p.w * 0.4, p.h * 0.42],
            [p.w * 0.6, p.h * 0.42],
            [p.w * 0.6, p.h * 0.58],
            [p.w * 0.4, p.h * 0.58],
          ]),
      )
      setNote(t(q ? 'scan.found' : 'scan.notfound'))
      setStep('size')
    } catch (e) {
      if (mine === job.current) setNote(wrong((e as Error).message))
    } finally {
      if (mine === job.current) setBusy('')
    }
  }
  // ---- Step 2: size ----
  const real = SHEETS[sheet],
    frame: Quad = [
      [0, 0],
      [real.w, 0],
      [real.w, real.h],
      [0, real.h],
    ]
  const toCm = useMemo(() => (quad ? warpBetween(quad, frame) : null), [quad, sheet]),
    toPhoto = useMemo(() => (quad ? warpBetween(frame, quad) : null), [quad, sheet])
  const goodSheet =
    !!quad &&
    !!toCm &&
    toCm.every(Number.isFinite) &&
    quad.every((p, i) => {
      const a = quad[(i + 1) % 4],
        b = quad[(i + 2) % 4]
      return (a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0]) > 0
    })
  // ---- Step 3: trace ----
  const retrace = async (tapped: typeof taps) => {
    if (!photo || !quad) return
    const mine = ++job.current
    setTaps(tapped)
    if (!tapped.cloth.length) {
      setEdge(null)
      return
    }
    setBusy(t('scan.tracing'))
    setPick(-1)
    const e = await traceCloth(photo, { ...tapped, ignore: quad })
    if (mine !== job.current) return
    setBusy('')
    if (e) {
      play('chalk')
      setEdge(e)
      setNote(t(runsOff(e, photo.w, photo.h) ? 'scan.runsoff' : `scan.traced.${kind}`))
    } else setNote(t('scan.cant'))
  }
  const drawn = useRef(0)
  useLayoutEffect(() => {
    if (!edge || !line.current || drawn.current === job.current) return
    drawn.current = job.current
    const tween = gsap.fromTo(
      line.current,
      { strokeDashoffset: 1 },
      { strokeDashoffset: 0, duration: 1.2, ease: 'power1.inOut' },
    )
    return () => {
      tween.progress(1).kill()
    }
  }, [edge])
  const byHand = () => {
    if (!photo) return
    setEdge(
      Array.from({ length: 10 }, (_, i): Pt => [
        photo.w * (0.5 + 0.3 * Math.cos((i * Math.PI) / 5)),
        photo.h * (0.5 + 0.3 * Math.sin((i * Math.PI) / 5)),
      ]),
    )
    setTool('points')
    setNote(t('scan.points'))
  }

  // ---- Dragging corners and points ----
  const at = (e: { clientX: number; clientY: number }): Pt => {
    const m = svg.current!.getScreenCTM()!.inverse()
    return [e.clientX * m.a + m.e, e.clientY * m.d + m.f]
  }
  const hold = (e: React.PointerEvent, from: Pt, put: (p: Pt) => void, done?: () => void) => {
    e.preventDefault()
    e.stopPropagation()
    const c = at(e),
      dx = from[0] - c[0],
      dy = from[1] - c[1],
      id = e.pointerId
    setHot(from)
    const lim = (p: Pt): Pt => [Math.max(0, Math.min(photo!.w, p[0])), Math.max(0, Math.min(photo!.h, p[1]))]
    const move = (v: PointerEvent) => {
      if (v.pointerId !== id) return
      const q = at(v),
        p = lim([q[0] + dx, q[1] + dy])
      put(p)
      setHot(p)
    }
    const up = (v: PointerEvent) => {
      if (v.pointerId !== id) return
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
      setHot(null)
      done?.()
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
  }
  const keyMove = (e: React.KeyboardEvent, from: Pt, put: (p: Pt) => void) => {
    const d = e.shiftKey ? 10 : 1,
      k = ({ ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] } as Record<string, Pt>)[e.key]
    if (k) {
      e.preventDefault()
      put([from[0] + k[0], from[1] + k[1]])
    }
  }
  const putCorner = (i: number) => (p: Pt) => setQuad(q => q && (q.map((v, j) => (j === i ? p : v)) as Quad))
  const putPoint = (i: number) => (p: Pt) => setEdge(q => q && q.map((v, j) => (j === i ? p : v)))
  const snap = () => {
    if (photo && quad) {
      setQuad(refineSheet(photo.full, quad, Math.max(5, photo.w / 200)))
      setNote(t('scan.snapped'))
    }
  }
  // The magnifier shows what is under your finger.
  useEffect(() => {
    const c = loupe.current
    if (!c || !hot || !photo) return
    const x = c.getContext('2d')!,
      z = 3 / px,
      im = new Image()
    im.onload = () => {
      x.fillStyle = '#083b30'
      x.fillRect(0, 0, 132, 132)
      x.drawImage(im, hot[0] - 66 / z, hot[1] - 66 / z, 132 / z, 132 / z, 0, 0, 132, 132)
      x.strokeStyle = '#e5386d'
      x.lineWidth = 2
      x.beginPath()
      x.moveTo(66, 48)
      x.lineTo(66, 84)
      x.moveTo(48, 66)
      x.lineTo(84, 66)
      x.stroke()
    }
    im.src = photo.url
  }, [hot, photo, px])

  // ---- Step 4: check ----
  const flat = useMemo(() => {
    if (step !== 'finish' || !edge || !toCm || !toPhoto || !photo) return null
    const p = edge.map(mapper(toCm)),
      f = flatten(photo, p, mapper(toPhoto), 700)
    let far: [Pt, Pt] = [p[0], p[1]],
      d = 0
    for (const a of p)
      for (const b of p) {
        const l = Math.hypot(a[0] - b[0], a[1] - b[1])
        if (l > d) {
          d = l
          far = [a, b]
        }
      }
    return { p, ...f, far, d }
  }, [step, edge, toCm, toPhoto, photo])
  const turned = flat?.p.map(q => spin(q, rot)),
    tb = turned && bounds(turned)
  const shown =
    tb &&
    (() => {
      const w = tb.x1 - tb.x0,
        h = tb.y1 - tb.y0,
        m = Math.max(w, h) * 0.09
      return { x: tb.x0 - m, y: tb.y0 - m, w: w + m * 2, h: h + m * 2, u: Math.max(w, h) / 100 }
    })()
  const toFinish = () => {
    if (!edge || !toCm) return
    if (!sane(toCm, edge)) {
      setNote(t('scan.badsheet'))
      return
    }
    const b = bounds(edge.map(mapper(toCm))),
      big = Math.max(b.x1 - b.x0, b.y1 - b.y0)
    if (big > 400 || big < 3) {
      setNote(t('scan.toobig', { n: long(big, 0) }))
      return
    }
    // Start the same way up as the photo, whichever way the sheet was lying.
    if (rot === 0 && photo) {
      const m = mapper(toCm),
        c = innerPoint(edge),
        o = m(c),
        r = m([c[0] + 20, c[1]])
      setRot(-Math.round((Math.atan2(r[1] - o[1], r[0] - o[0]) * 2) / Math.PI) * 90)
    }
    setStep('finish')
    setNote('')
    setFlawPick(-1)
    setFlawTool('')
  }
  const markFlaw = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!flawTool || !flat) return
    const m = e.currentTarget.getScreenCTM()!.inverse(),
      p = spin([e.clientX * m.a + m.e, e.clientY * m.d + m.f], -rot)
    if (!inside(p, flat.p)) return
    setFlawPick(flaws.length)
    setFlaws([...flaws, { at: p, r: 2.5 / scale, kind: flawTool }])
    setFlawTool('')
  }
  const tapeSet = (s: string) => {
    setTapeText(s)
    const n = typed(parseFloat(s))
    setScale(flat && n > 1 && n < 500 && n / flat.d > 0.5 && n / flat.d < 2 ? n / flat.d : 1)
  }
  const finish = () => {
    if (!flat || !photo || !toPhoto || !turned || !tb) return
    const PAD = 9,
      go = (p: Pt): Pt => {
        const [x, y] = spin(p, rot)
        return [(x - tb.x0) * scale + PAD, (y - tb.y0) * scale + PAD]
      },
      back = (p: Pt): Pt => spin([(p[0] - PAD) / scale + tb.x0, (p[1] - PAD) / scale + tb.y0], -rot)
    const fine = simplify(flat.p.map(go), kind === 'scrap' ? 0.25 : 0.12)
    if (kind === 'scrap') {
      const f = flatten(photo, fine, p => mapper(toPhoto)(back(p)))
      onScrap({
        id: newId(),
        name: name.trim() || t('scan.name.scrap'),
        edge: fine,
        flaws: flaws.map(q => ({ ...q, at: go(q.at), r: q.r * scale })),
        ...f,
      })
    } else {
      const part: MyPart = {
          key: newId(),
          name: name.trim() || t('scan.name.part'),
          qty,
          mirror: mirror && qty > 1,
          seam,
          poly: centre(fine),
        },
        old = patterns.find(p => p.id === into)
      onPattern(
        old
          ? { ...old, parts: [...old.parts, part] }
          : { id: `mine-${newId()}`, name: set.trim() || name.trim() || t('scan.name.pattern'), parts: [part] },
      )
    }
  }
  const free = patterns.filter(p => !busyIds.includes(p.id)),
    stepNo = STEPS.indexOf(step)
  const back = () => {
    job.current++
    setBusy('')
    setNote('')
    if (stepNo) setStep(STEPS[stepNo - 1])
    else onCancel()
  }
  /** What the Listen button says on this step. */
  const aloud = {
    photo: [t(`scan.how1.${kind}`), t('scan.how2'), t('scan.how3')],
    size: [t('scan.frame')],
    trace: [t(`scan.taponce.${kind}`)],
    finish: [t(`scan.h.finish.${kind}`), t('scan.tape'), t('scan.threads')],
  }[step].join(' ')
  const hr = 9 * px,
    touch = 24 * px

  return (
    <div className="scan">
      <header>
        <h1 className="logo">Offcut</h1>
        <StepList items={STEPS.map(s => [s, t(`scan.${s}`)])} now={step} label={t('step.label')} />
        <button className="quit" onClick={onCancel}>
          {t('ask.cancel')}
        </button>
      </header>
      <aside className="guide">
        <div className="headline">
          <h2 ref={head} tabIndex={-1}>
            {t(step === 'size' ? 'scan.h.size' : `scan.h.${step}.${kind}`)}
          </h2>
          <Listen text={aloud} />
        </div>
        {step === 'photo' && (
          <>
            <ol className="how">
              <li>{t(`scan.how1.${kind}`)}</li>
              <li>{t('scan.how2')}</li>
              <li>{t('scan.how3')}</li>
            </ol>
            <label className="go file">
              <input
                type="file"
                accept="image/*"
                disabled={!!busy}
                onChange={e => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f) open(f)
                }}
              />
              {t('scan.take')}
            </label>
            <button
              className="alt"
              disabled={!!busy}
              onClick={() => open(kind === 'scrap' ? scrapPhoto : patternPhoto)}
            >
              {t('scan.trysample')}
            </button>
            <p className="fine">{t('scan.private')}</p>
          </>
        )}
        {step === 'size' && quad && (
          <>
            <p>{t('scan.frame')}</p>
            <div className="chips" role="group" aria-label={t('scan.with')}>
              {(Object.keys(SHEETS) as (keyof typeof SHEETS)[]).map(k => (
                <button key={k} aria-pressed={sheet === k} onClick={() => setSheet(k)}>
                  {t(SHEETS[k].name)}
                </button>
              ))}
            </div>
            {sheet === 'card' && <p className="fine">{t('scan.cardhint')}</p>}
            <button className="alt" onClick={snap}>
              {t('scan.snap')}
            </button>
            <button className="alt" onClick={() => setQuad([quad[1], quad[2], quad[3], quad[0]])}>
              {t('scan.turnsheet')}
            </button>
            <button
              className="go"
              disabled={!goodSheet}
              onClick={() => {
                setStep('trace')
                setNote(edge ? '' : t(`scan.taponce.${kind}`))
              }}
            >
              {t('scan.next.trace')}
            </button>
          </>
        )}
        {step === 'trace' && (
          <>
            <div className="chips col" role="group" aria-label={t('scan.tapdoes')}>
              <button aria-pressed={tool === 'cloth'} onClick={() => setTool('cloth')}>
                {t(`scan.add.${kind}`)}
              </button>
              <button aria-pressed={tool === 'table'} disabled={!edge} onClick={() => setTool('table')}>
                {t('scan.untable')}
              </button>
              <button aria-pressed={tool === 'points'} disabled={!edge} onClick={() => setTool('points')}>
                {t('scan.move')}
              </button>
            </div>
            {tool === 'points' && edge && (
              <button
                className="alt"
                disabled={pick < 0 || edge.length < 5}
                onClick={() => {
                  setEdge(edge.filter((_, i) => i !== pick))
                  setPick(-1)
                }}
              >
                {t('scan.delpoint')}
              </button>
            )}
            {!edge && (
              <button className="alt" onClick={byHand}>
                {t('scan.byhand')}
              </button>
            )}
            {(edge || taps.cloth.length > 0) && (
              <button
                className="alt"
                onClick={() => {
                  job.current++
                  setBusy('')
                  setEdge(null)
                  setTaps({ cloth: [], table: [] })
                  setTool('cloth')
                  setNote(t(`scan.taponce.${kind}`))
                }}
              >
                {t('scan.again')}
              </button>
            )}
            <button className="go" disabled={!edge || !!busy} onClick={toFinish}>
              {t('scan.next.check')}
            </button>
          </>
        )}
        {step === 'finish' && flat && tb && (
          <>
            <p>
              <b className="dims">{size2((tb.x1 - tb.x0) * scale, (tb.y1 - tb.y0) * scale, 1)}</b>
            </p>
            <label className="lab" htmlFor="tape">
              {t('scan.tape')}
            </label>
            <div className="tapebox">
              <input
                id="tape"
                inputMode="decimal"
                value={tapeText}
                placeholder={inUnit(flat.d)}
                onChange={e => tapeSet(e.target.value)}
              />
              <span>{unitWord()}</span>
            </div>
            <p className="fine">{t('scan.tape.how', { n: long(flat.d) })}</p>
            <span className="lab">{t('scan.threads')}</span>
            <div className="turns">
              {[
                [-15, '↺ 15°'],
                [-2, '↺ 2°'],
                [2, '2° ↻'],
                [15, '15° ↻'],
              ].map(([d, face]) => (
                <button
                  key={face}
                  aria-label={t(+d < 0 ? 'scan.turn.left' : 'scan.turn.right', { n: Math.abs(+d) })}
                  onClick={() => setRot(r => r + +d)}
                >
                  {face}
                </button>
              ))}
            </div>
            {kind === 'scrap' ? (
              <>
                <span className="lab">{t('scan.damage')}</span>
                <div className="turns two">
                  <button
                    aria-pressed={flawTool === 'stain'}
                    onClick={() => setFlawTool(flawTool === 'stain' ? '' : 'stain')}
                  >
                    {t('scan.stain')}
                  </button>
                  <button
                    aria-pressed={flawTool === 'hole'}
                    onClick={() => setFlawTool(flawTool === 'hole' ? '' : 'hole')}
                  >
                    {t('scan.hole')}
                  </button>
                </div>
                {flawTool && <p className="fine">{t(`scan.tap.${flawTool}`)}</p>}
                {flaws[flawPick] && (
                  <div className="turns">
                    <button
                      onClick={() =>
                        setFlaws(flaws.map((f, i) => (i === flawPick ? { ...f, r: Math.max(0.5, f.r - 0.5) } : f)))
                      }
                    >
                      {t('scan.smaller')}
                    </button>
                    <button
                      onClick={() =>
                        setFlaws(flaws.map((f, i) => (i === flawPick ? { ...f, r: Math.min(20, f.r + 0.5) } : f)))
                      }
                    >
                      {t('scan.bigger')}
                    </button>
                    <button
                      onClick={() => {
                        setFlaws(flaws.filter((_, i) => i !== flawPick))
                        setFlawPick(-1)
                      }}
                    >
                      {t('way.remove')}
                    </button>
                  </div>
                )}
                <label className="lab" htmlFor="nm">
                  {t('scan.namescrap')}
                </label>
                <input
                  id="nm"
                  value={name}
                  maxLength={30}
                  placeholder={t('scan.namescrap.eg')}
                  onChange={e => setName(e.target.value)}
                />
              </>
            ) : (
              <>
                <label className="lab" htmlFor="nm">
                  {t('scan.namepart')}
                </label>
                <input
                  id="nm"
                  value={name}
                  maxLength={24}
                  placeholder={t('part.Sleeve')}
                  onChange={e => setName(e.target.value)}
                />
                <span className="lab">{t('scan.howmany')}</span>
                <div className="turns" role="group" aria-label={t('scan.howmany')}>
                  {[1, 2, 3, 4].map(n => (
                    <button
                      key={n}
                      aria-pressed={qty === n}
                      onClick={() => {
                        setQty(n)
                        setMirror(n > 1)
                      }}
                    >
                      {n}
                    </button>
                  ))}
                </div>
                <label className="tick">
                  <input
                    type="checkbox"
                    checked={mirror && qty > 1}
                    disabled={qty < 2}
                    onChange={e => setMirror(e.target.checked)}
                  />
                  {t('scan.mirror')}
                </label>
                <label className="tick">
                  <input type="checkbox" checked={seam} onChange={e => setSeam(e.target.checked)} />
                  {t('scan.seam')}
                </label>
                <label className="lab" htmlFor="into">
                  {t('scan.garment')}
                </label>
                <select id="into" value={into} onChange={e => setInto(e.target.value)}>
                  <option value="new">{t('scan.newgarment')}</option>
                  {free.map(p => (
                    <option key={p.id} value={p.id}>
                      {t('scan.addto', { name: p.name })}
                    </option>
                  ))}
                </select>
                {into === 'new' && (
                  <input
                    aria-label={t('scan.garmentname')}
                    value={set}
                    maxLength={24}
                    placeholder={t('scan.garmentname.eg')}
                    onChange={e => setSet(e.target.value)}
                  />
                )}
              </>
            )}
            <button className="go" onClick={finish}>
              {t(`scan.done.${kind}`)}
            </button>
          </>
        )}
        <button className="back" onClick={back}>
          {t('back')}
        </button>
      </aside>
      <main
        className={over ? 'over' : ''}
        onDragOver={e => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={e => {
          e.preventDefault()
          setOver(false)
          const f = e.dataTransfer.files[0]
          if (f && step === 'photo' && !busy) open(f)
        }}
      >
        {step === 'photo' && (
          <svg className="demo" viewBox="0 0 400 300" role="img" aria-label={t('scan.demo')}>
            <rect x="20" y="16" width="360" height="268" rx="22" fill="#17231f" />
            <rect x="34" y="30" width="332" height="240" rx="8" fill="#b98d62" />
            <path d="M34 110H366M34 190H366" stroke="#a67b52" strokeWidth="2" />
            <path d="M150 66L236 54L330 72L342 140L316 172L334 232L230 222L168 238L140 160Z" fill="#26327f" />
            <path
              d="M150 66L236 54L330 72L342 140L316 172L334 232L230 222L168 238L140 160Z"
              fill="none"
              stroke="#ffc9d6"
              strokeWidth="4"
              strokeDasharray="11 6"
            />
            <rect x="58" y="98" width="58" height="82" fill="#fff" />
            <text x="87" y="145" textAnchor="middle" fontSize="18" fontWeight="700" fill="#17231f">
              A4
            </text>
          </svg>
        )}
        {(step === 'size' || step === 'trace') && photo && quad && (
          <svg
            ref={svg}
            className={`photo ${tool}`}
            viewBox={`0 0 ${photo.w} ${photo.h}`}
            aria-label={t('scan.yours')}
            onPointerUp={e => {
              if (step !== 'trace' || busy || tool === 'points' || hot) return
              const p = at(e)
              if (p[0] < 0 || p[1] < 0 || p[0] > photo.w || p[1] > photo.h) return
              if (inside(p, quad)) {
                setNote(t('scan.thatspaper'))
                return
              }
              retrace(
                tool === 'cloth' ? { ...taps, cloth: [...taps.cloth, p] } : { ...taps, table: [...taps.table, p] },
              )
            }}
          >
            <image href={photo.url} width={photo.w} height={photo.h} />
            {step === 'size' ? (
              <>
                <path
                  d={`M0 0H${photo.w}V${photo.h}H0Z${toPath(quad)}`}
                  fillRule="evenodd"
                  fill="#083b30"
                  opacity=".5"
                />
                <path d={toPath(quad)} fill="none" stroke="#e5386d" strokeWidth={2 * px} />
                <text
                  x={(quad[0][0] + quad[1][0]) / 2}
                  y={(quad[0][1] + quad[1][1]) / 2}
                  fontSize={15 * px}
                  className="lbl"
                  strokeWidth={4 * px}
                >
                  {long(real.w)}
                </text>
                {quad.map((p, i) => (
                  <g
                    key={i}
                    className="dot"
                    tabIndex={0}
                    role="button"
                    aria-label={t('scan.corner', { n: i + 1 })}
                    transform={`translate(${p[0]} ${p[1]})`}
                    onPointerDown={e => hold(e, p, putCorner(i))}
                    onKeyDown={e => keyMove(e, p, putCorner(i))}
                  >
                    <circle r={touch} fill="#0000" />
                    <circle r={hr} fill="none" stroke="#fff" strokeWidth={5 * px} />
                    <circle r={hr} fill="none" stroke="#e5386d" strokeWidth={2.5 * px} />
                  </g>
                ))}
              </>
            ) : (
              <>
                {edge && (
                  <>
                    <mask id="scanreveal" maskUnits="userSpaceOnUse" x="0" y="0" width={photo.w} height={photo.h}>
                      <path
                        ref={line}
                        d={toPath(edge)}
                        pathLength={1}
                        fill="none"
                        stroke="#fff"
                        strokeWidth={14 * px}
                        strokeDasharray="1 1"
                      />
                    </mask>
                    <path
                      d={`M0 0H${photo.w}V${photo.h}H0Z${toPath(edge)}`}
                      fillRule="evenodd"
                      fill="#083b30"
                      opacity=".5"
                    />
                    <g mask="url(#scanreveal)">
                      <path d={toPath(edge)} fill="none" stroke="#17231f" strokeWidth={6 * px} opacity=".6" />
                      <path
                        d={toPath(edge)}
                        fill="none"
                        stroke="#ffc9d6"
                        strokeWidth={3.5 * px}
                        strokeDasharray={`${12 * px} ${5 * px}`}
                      />
                    </g>
                  </>
                )}
                {taps.table.map((p, i) => (
                  <path key={i} d={`M${p[0] - 6 * px} ${p[1]}h${12 * px}`} stroke="#fff" strokeWidth={4 * px} />
                ))}
                {taps.cloth.map((p, i) => (
                  <path
                    key={i}
                    d={`M${p[0] - 6 * px} ${p[1]}h${12 * px}M${p[0]} ${p[1] - 6 * px}v${12 * px}`}
                    stroke="#ffd02e"
                    strokeWidth={4 * px}
                  />
                ))}
                {tool === 'points' && edge && (
                  <>
                    {edge.map((p, i) => {
                      const q = edge[(i + 1) % edge.length],
                        m: Pt = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
                      return (
                        Math.hypot(p[0] - q[0], p[1] - q[1]) > 72 * px && (
                          <g
                            key={'m' + i}
                            className="dot"
                            transform={`translate(${m[0]} ${m[1]})`}
                            onPointerDown={e => {
                              setEdge([...edge.slice(0, i + 1), m, ...edge.slice(i + 1)])
                              setPick(i + 1)
                              hold(e, m, putPoint(i + 1))
                            }}
                          >
                            <circle r={touch} fill="#0000" />
                            <circle r={4 * px} fill="#ffc9d6" stroke="#17231f" strokeWidth={px} />
                          </g>
                        )
                      )
                    })}
                    {edge.map((p, i) => (
                      <g
                        key={i}
                        className="dot"
                        tabIndex={0}
                        role="button"
                        aria-label={t('scan.point', { n: i + 1 })}
                        transform={`translate(${p[0]} ${p[1]})`}
                        onFocus={() => setPick(i)}
                        onPointerDown={e => {
                          // Touch areas can overlap where points are close, so take the nearest one.
                          const c = at(e),
                            far = (q: Pt) => Math.hypot(q[0] - c[0], q[1] - c[1]),
                            n = edge.reduce((m, q, k) => (far(q) < far(edge[m]) ? k : m), i)
                          setPick(n)
                          hold(e, edge[n], putPoint(n))
                        }}
                        onKeyDown={e => keyMove(e, p, putPoint(i))}
                      >
                        <circle r={touch} fill="#0000" />
                        <circle
                          r={7 * px}
                          fill={pick === i ? '#ffd02e' : '#fff'}
                          stroke="#e5386d"
                          strokeWidth={2.5 * px}
                        />
                      </g>
                    ))}
                  </>
                )}
              </>
            )}
          </svg>
        )}
        {step === 'finish' && flat && shown && tb && (
          <svg
            className={`photo ${flawTool ? 'cloth' : ''}`}
            viewBox={`${shown.x} ${shown.y} ${shown.w} ${shown.h}`}
            role="img"
            aria-label={t('scan.flat')}
            onPointerUp={markFlaw}
          >
            <g transform={`rotate(${rot})`}>
              <clipPath id="flat">
                <path d={toPath(flat.p)} />
              </clipPath>
              <path
                d={toPath(flat.p)}
                fill="#062d25"
                transform={`rotate(${-rot}) translate(${shown.u} ${1.4 * shown.u}) rotate(${rot})`}
              />
              <image
                href={flat.img}
                {...{ x: flat.box.x, y: flat.box.y, width: flat.box.w, height: flat.box.h }}
                clipPath="url(#flat)"
                preserveAspectRatio="none"
              />
              <path
                d={toPath(flat.p)}
                fill="none"
                stroke="#ffc9d6"
                strokeWidth={0.7 * shown.u}
                strokeDasharray={`${2.2 * shown.u} ${shown.u}`}
              />
              {flaws.map((f, i) => (
                <circle
                  key={i}
                  cx={f.at[0]}
                  cy={f.at[1]}
                  r={f.r}
                  fill={f.kind === 'hole' ? '#0d5a48' : '#6b3b2a66'}
                  stroke="#ffd02e"
                  strokeWidth={(i === flawPick ? 0.9 : 0.5) * shown.u}
                  strokeDasharray={`${1.2 * shown.u} ${0.7 * shown.u}`}
                  onPointerUp={e => {
                    if (!flawTool) {
                      e.stopPropagation()
                      setFlawPick(i)
                    }
                  }}
                />
              ))}
              <path
                d={`M${flat.far[0].join(' ')}L${flat.far[1].join(' ')}`}
                stroke="#17231f"
                strokeWidth={1.1 * shown.u}
              />
              <path
                d={`M${flat.far[0].join(' ')}L${flat.far[1].join(' ')}`}
                stroke="#ffd02e"
                strokeWidth={0.6 * shown.u}
              />
            </g>
            {(() => {
              const c = innerPoint(turned!),
                u = shown.u
              return (
                <g pointerEvents="none">
                  <path
                    d={`M${c[0]} ${c[1] - 12 * u}V${c[1] + 12 * u}m${-2.5 * u} ${-3 * u}l${2.5 * u} ${3 * u}l${2.5 * u} ${-3 * u}M${c[0] - 2.5 * u} ${c[1] - 9 * u}l${2.5 * u} ${-3 * u}l${2.5 * u} ${3 * u}`}
                    fill="none"
                    stroke="#17231f"
                    strokeWidth={2.2 * u}
                    strokeLinejoin="round"
                  />
                  <path
                    d={`M${c[0]} ${c[1] - 12 * u}V${c[1] + 12 * u}m${-2.5 * u} ${-3 * u}l${2.5 * u} ${3 * u}l${2.5 * u} ${-3 * u}M${c[0] - 2.5 * u} ${c[1] - 9 * u}l${2.5 * u} ${-3 * u}l${2.5 * u} ${3 * u}`}
                    fill="none"
                    stroke="#fff6f2"
                    strokeWidth={u}
                    strokeLinejoin="round"
                  />
                </g>
              )
            })()}
          </svg>
        )}
        {hot && (
          <canvas
            ref={loupe}
            className={`loupe ${photo && hot[0] < photo.w / 2 ? 'right' : ''}`}
            width="132"
            height="132"
            aria-hidden="true"
          />
        )}
        <p className={busy ? 'say' : 'say told'} role={busy ? 'status' : undefined}>
          {busy ? (
            <span className="stitching">
              <svg viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true">
                <path d="M2 6H198" />
              </svg>
              {busy}
            </span>
          ) : (
            note
          )}
        </p>
      </main>
    </div>
  )
}
