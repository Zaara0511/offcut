import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { Bolt, Fabrics, Scissors } from './art'
import { Board, Order, Piece, newId, oneWayOf, partOf, partsOf, piecesFor, rollOf } from './data'
import { ClothStep, WidthStep } from './ClothStep'
import { GarmentList, SizeSheet, Ways } from './Drawer'
import { Answer, Job } from './fits'
import { Flow, before, useFlow } from './flow'
import { Measures, garment, sizeOf } from './garments'
import { bounds, inside, pointAlong, toPath } from './geometry'
import {
  Status,
  arrange,
  check,
  extent,
  nudge,
  onGrain,
  outline,
  settleInto,
  shapes,
  toBuy,
  toItem,
  wrongWayUp,
} from './layout'
import { MyScrap, SAMPLES, useLibrary } from './library'
import { Layout, nester, simpleRows } from './nest'
import { PieceView } from './PieceView'
import { CutSummary } from './CutSummary'
import { readCut, writeCut } from './cut'
import { wholeIds } from './jobs'
import { Menu } from './Menu'
import { ruler } from './ruler'
import { PieceTools } from './PieceTools'
import Ticket, { Trouble } from './Ticket'
import { Tour } from './Tour'
import { Screen } from './tips'
import TopBar from './TopBar'
import { clothName, garmentName, list, missing, nameOf, pieceName, sizeWord } from './words'
import { useSettings } from './settings'
import { rollWidth } from './units'
import Print from './Print'
import { settle as moveAside, leftovers } from './leftovers'
import { crop } from './photo'
import { orderName } from './sheets'
import { play } from './sound'
import Stash, { clothPath, colourOf } from './Stash'
import Home from './Home'
import { t, tn } from './i18n'
import { At, Step, go, goBackTo, isStep, setGuard, useAt } from './route'
import Scan from './Scan'
import { Bar, FlowSteps } from './Steps'
import { empty, makeOrder, useBook, useTable } from './store'
import { think } from './think'
import { AskSave } from './Ask'
import { announce, hideToast } from './toast'
import { useFits } from './useFits'

const still = matchMedia('(prefers-reduced-motion: reduce)').matches
if (still) gsap.globalTimeline.timeScale(1000)
type Drag = { piece: Piece; fresh: boolean; moved: boolean; dx: number; dy: number; sx: number; sy: number }

/** The garments and pieces of a board, without one garment. */
const without = (b: Board, id: string): Board => ({
  ...b,
  orders: b.orders.filter(o => o.id !== id),
  pieces: b.pieces.filter(p => p.order !== id),
})

const areaOf = (o: Order) => partsOf(o).reduce((n, p) => n + p.area * p.qty, 0)

export default function App() {
  const { lang } = useSettings()
  const lib = useLibrary()
  const { cloth, board, boards, canUndo, canRedo, send } = useTable(lib.cloths)
  const at = useAt(),
    { flow: chosenFlow, draft, change: keepFlow } = useFlow()
  const [fresh, setFresh] = useState<{ fresh: string[]; hello: string }>({ fresh: [], hello: '' })
  const { orders, pieces } = board
  /** Old links, and links to a step that has nothing to show yet, open the nearest step that does. */
  const place: At =
      at === 'table'
        ? orders.length
          ? 'layout'
          : 'home'
        : at === 'size' && !draft
          ? 'garment'
          : at === 'cut' && !orders.length
            ? 'layout'
            : at,
    step: Step | null = isStep(place) ? place : null
  // Once a cloth is on the table, the cloth itself says which way in this was.
  const flow: Flow = chosenFlow === 'order' || step === 'cloth' ? chosenFlow : cloth.roll ? 'new' : 'scrap'
  /** Where the scan, print and cloth pieces screens return to. */
  const base = useRef<At>('home')
  useEffect(() => {
    if (place === 'home' || isStep(place)) base.current = place
  }, [place])
  const back = () => goBackTo(base.current)
  const { book, write: writeBook, keep, forget } = useBook()
  const [sel, setSel] = useState<string | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [settle, setSettle] = useState<{ id: string; dx: number; dy: number } | null>(null)
  /** A cut whose leftover wasn't saved before the page was closed or reloaded. */
  const [kept] = useState(() => readCut(board, cloth))
  const [stage, setStage] = useState<'plan' | 'thinking' | 'cutting' | 'cut'>(kept ? 'cut' : 'plan')
  /** The best layout so far while the engine is searching, and how many it has tried. */
  const [live, setLive] = useState<Piece[] | null>(null),
    [tries, setTries] = useState(0)
  const halt = useRef<(() => void) | null>(null)
  const [say, write] = useState('')
  const setSay = useCallback((text: string) => {
    write(text)
    if (text) announce(text)
    else hideToast()
  }, [])
  // A message in the old language would look out of place.
  useEffect(() => setSay(''), [lang])
  /** Where the person was going when we stopped to ask about the unsaved leftover. */
  const [ask, setAsk] = useState<(() => void) | null>(null)
  const svg = useRef<SVGSVGElement>(null),
    chalk = useRef<SVGPathElement>(null),
    blades = useRef<SVGGElement>(null),
    tape = useRef<SVGRectElement>(null)
  const cutting = useRef<gsap.core.Timeline | null>(null),
    dragRef = useRef<Drag | null>(null)
  dragRef.current = drag
  const plan = stage === 'plan',
    /** Pieces can be moved by hand in the Layout step only. */
    hands = plan && step === 'layout'

  // ---- The Size step: does this garment, at this size, fit beside what is already on the cloth? ----
  const sizing = step === 'size' && flow !== 'order' ? draft : null,
    rest = useMemo(() => (draft ? without(board, draft.order.id) : board), [board, draft?.order.id]),
    fixed = useMemo(() => shapes(rest.pieces, rest.orders), [rest])
  const sizeJobs = useMemo<Job[] | null>(() => {
      if (!sizing || cloth.roll) return null
      const g = garment(sizing.order.garment)
      return Object.keys(g.sizes).map(s => ({
        key: s,
        order: { ...sizing.order, size: s, who: '', m: sizeOf(g, s) },
        orders: rest.orders,
        fixed,
      }))
    }, [sizing?.order.id, sizing?.order.garment, cloth, rest, fixed]),
    sizeFits = useFits(cloth, sizeJobs)
  // A standard size is already being checked above. Only other measurements need a check of their own.
  const ownJobs = useMemo<Job[] | null>(
      () =>
        sizing && (cloth.roll || !sizing.order.size)
          ? [{ key: '', order: sizing.order, orders: rest.orders, fixed }]
          : null,
      [sizing?.order, cloth, rest, fixed],
    ),
    ownFit = useFits(cloth, ownJobs)
  const result: Answer | null | undefined = !sizing
    ? undefined
    : ownJobs
      ? ownFit.got['']
      : sizeFits.got[sizing.order.size]
  /** The biggest standard size, smaller than this garment, that fits. */
  const smallerOf = (o: Order, got: Record<string, Answer | null | undefined>, busy: boolean) => {
    const g = garment(o.garment),
      now = areaOf(o),
      found = Object.keys(g.sizes)
        .filter(s => got[s]?.whole && areaOf({ ...o, m: sizeOf(g, s) }) < now - 1)
        .pop()
    return busy ? undefined : (found ?? null)
  }
  // ---- Garments with pieces left off: do they fit after all, and if not, which size would? ----
  const troubleJobs = useMemo<Job[] | null>(() => {
      if (step !== 'layout' || !plan) return null
      return orders
        .filter(o => pieces.some(p => p.order === o.id && !p.on))
        .flatMap(o => {
          const r = without(board, o.id),
            fixed = shapes(r.pieces, r.orders),
            g = garment(o.garment),
            jobs: Job[] = [{ key: `${o.id}|`, order: o, orders: r.orders, fixed }]
          for (const s of Object.keys(g.sizes)) {
            const order = { ...o, size: s, who: '', m: sizeOf(g, s) }
            if (areaOf(order) < areaOf(o) - 1) jobs.push({ key: `${o.id}|${s}`, order, orders: r.orders, fixed })
          }
          return jobs
        })
    }, [step === 'layout' && plan, board, cloth]),
    troubleFits = useFits(cloth, troubleJobs)
  const troubleOf = (id: string): Trouble => {
    const o = orders.find(q => q.id === id)!,
      { got, busy } = troubleFits,
      own = got[`${id}|`],
      smaller = smallerOf(
        o,
        Object.fromEntries(Object.keys(garment(o.garment).sizes).map(s => [s, got[`${id}|${s}`]])),
        busy,
      )
    return {
      fits: own === undefined ? undefined : !!own?.whole,
      onPutBack: () => placeOn(cloth.id, o, cloth.id, own?.pieces),
      onRemove: () => drop(o),
      smaller,
      onSmaller: s => {
        const a = got[`${id}|${s}`]
        if (a) placeOn(cloth.id, a.order, cloth.id, a.pieces)
      },
      onOther: () => (cloth.roll ? go('cloth') : findCloth(o, cloth.id)),
      onNew: () => {
        keepFlow({ flow: 'new' })
        placeOn('roll', o, cloth.id)
      },
    }
  }
  // In the Size step the mat shows how the garment would lie, before anything is placed.
  const seen = useMemo<Board>(
    () =>
      sizing
        ? { ...rest, orders: [...rest.orders, sizing.order], pieces: [...rest.pieces, ...(result?.pieces ?? [])] }
        : live
          ? { ...board, pieces: live }
          : board,
    [sizing, rest, result, live, board],
  )

  // While dragging, show the piece under the finger in place of its saved position.
  const laid = useMemo(
    () =>
      shapes(
        drag?.moved ? [...pieces.filter(p => p.id !== drag.piece.id), { ...drag.piece, on: true }] : seen.pieces,
        seen.orders,
      ),
    [pieces, seen, drag],
  )
  const status = useMemo(
    () =>
      Object.fromEntries(laid.map(s => [s.piece.id, check(s.o, s.piece.id, cloth, laid)])) as Record<string, Status>,
    [laid, cloth],
  )
  /** Saved positions only, so suggestions aren't recalculated in the middle of a drag. */
  const resting = useMemo(() => shapes(pieces, orders), [pieces, orders])
  const good = laid.filter(s => status[s.piece.id] === 'ok'),
    bad = laid.length - good.length
  const waiting = seen.pieces.filter(p => !p.on && p.id !== drag?.piece.id)
  const goodArea = good.reduce((n, s) => n + partOf(s.piece, seen.orders).area, 0)
  const metres = cloth.roll ? toBuy(laid, cloth) : 0,
    clothW = cloth.roll ? board.width * 2.54 : 0
  const used = cloth.roll
    ? metres
      ? Math.round((goodArea / (metres * 100 * clothW)) * 100)
      : 0
    : Math.round((goodArea / cloth.area) * 100)
  // ---- What the Cut step will cut: whole garments, and unfinished ones only when asked ----
  const whole = useMemo(() => wholeIds(orders, pieces, cloth), [orders, pieces, cloth]),
    [also, setAlso] = useState<string[]>(kept?.also ?? []),
    toCut = good.filter(s => whole.has(s.piece.order) || also.includes(s.piece.order)),
    cutArea = toCut.reduce((n, s) => n + partOf(s.piece, seen.orders).area, 0),
    cutMetres = cloth.roll ? toBuy(toCut, cloth) : 0,
    cutUsed = Math.round((cutArea / (cloth.roll ? Math.max(1, cutMetres * 100 * clothW) : cloth.area)) * 100)
  // Remembered from the first snip until the leftover is saved or the cut is undone.
  useEffect(() => {
    writeCut(
      stage === 'cut' || stage === 'cutting' ? { cloth: cloth.id, also, pieces: toCut.map(s => s.piece.id) } : null,
    )
  }, [stage])
  // After a reload, the unsaved cut is what to go on with, whichever screen the address names.
  useLayoutEffect(() => {
    if (!kept) return
    base.current = 'cut'
    if (place !== 'cut' && place !== 'print') go('cut')
  }, [])
  const offGrain = good.filter(s => !onGrain(s.piece, cloth, partOf(s.piece, seen.orders).anyWay)).length,
    upside = good.filter(s => wrongWayUp(s.piece, cloth)).length
  // The yardstick: how much a tailor would use laying the same pieces in straight rows.
  const rowsNeed = useMemo(
    () =>
      cloth.roll && pieces.length
        ? (Math.ceil(
            simpleRows(
              pieces.map(p => toItem(p, orders)),
              clothW,
            ) / 5,
          ) *
            5) /
          100
        : 0,
    [cloth, clothW, pieces, orders],
  )
  const chosen = pieces.find(p => p.id === sel && p.on)

  // The view follows the saved layout, so it never jumps in the middle of a drag.
  const view = useMemo(() => {
    if (!cloth.roll) {
      const b = bounds(cloth.edge ?? cloth.poly),
        w = Math.max(cloth.edge ? 0 : 100, b.x1 + 9, (b.y1 + 14) * 0.9),
        u = w / 100
      return { x: 0, y: 0, w, h: Math.max(cloth.edge ? 0 : 82, b.y1 + 11 * u), u, edge: 0 }
    }
    const edge = Math.max(
        clothW * 1.15,
        extent(shapes(pieces, orders), cloth) + 26,
        extent(shapes(seen.pieces, seen.orders), cloth) + 26,
      ),
      w = edge * 1.12 + 6,
      u = w / 100
    return { x: -4 * u, y: -5 * u, w: w + 1 * u, h: clothW + 16 * u, u, edge }
  }, [cloth, clothW, pieces, orders, seen])
  const clothD = cloth.roll ? `M0 0H${view.edge}V${clothW}H0Z` : clothPath(cloth)
  const tapeY = cloth.roll ? clothW + 5 * view.u : view.h - 5 * view.u

  /** How many screen pixels a centimetre of cloth takes, so writing on the cloth stays readable on phones. */
  const [px, setPx] = useState(0)
  const type = Math.max(2.05 * view.u, px && 12 / px)
  /** The tape runs along the cloth: its whole width, or on new cloth as far as there is to cut. */
  const tapeX = cloth.roll ? 0 : bounds(cloth.edge ?? cloth.poly).x0,
    tapeLen = cloth.roll ? view.edge : bounds(cloth.edge ?? cloth.poly).x1 - tapeX,
    tapeOut = cloth.roll ? cutMetres * 100 : tapeLen,
    tapeType = Math.min(3 * view.u, Math.max(2 * view.u, px && 12 / px)),
    marks = ruler(tapeLen, tapeType * 4.6)

  const save = useCallback(
    (next: Partial<Board>) => send({ type: 'board', board: { ...board, ...next } }),
    [send, board],
  )
  const toCm = (e: { clientX: number; clientY: number }) => {
    const m = svg.current!.getScreenCTM()!.inverse()
    return { x: e.clientX * m.a + m.e, y: e.clientY * m.d + m.f }
  }

  // ---- Garments ----
  /** Opens the Size step. Nothing goes on the cloth until "Place on cloth". */
  const pick = (id: string, found?: Answer) => {
    // Coming back to the same garment keeps the measurements already chosen.
    if (draft?.order.garment !== id || orders.some(o => o.id === draft.order.id))
      keepFlow({ draft: { order: found ? { ...found.order, id: newId() } : makeOrder(id), on: null } })
    go('size')
  }
  /** Changes the size of a garment that is already on this cloth. */
  const edit = (o: Order) => {
    keepFlow({ draft: { order: o, on: cloth.id }, flow: 'scrap' })
    go('size')
  }
  const size = (m: Measures, s: string, who = '') =>
    draft && keepFlow({ draft: { ...draft, order: { ...draft.order, m, size: s, who } } })
  /** Puts a garment on a cloth, taking it off the one it was on. Pieces laid by hand stay put if they still fit. */
  const placeOn = (id: string, o: Order, from: string | null, found?: Piece[]) => {
    const b = boards[id] ?? empty(),
      c = oneWayOf(id === 'roll' ? rollOf(b.width) : lib.cloths.find(q => q.id === id)!, b.oneWay),
      was = b.orders.find(q => q.id === o.id),
      all = was ? b.orders.map(q => (q.id === o.id ? o : q)) : [...b.orders, o],
      mine = b.pieces.filter(p => p.order === o.id),
      others = b.pieces.filter(p => p.order !== o.id),
      now = shapes(b.pieces, all),
      same = !!was && JSON.stringify(was.m) === JSON.stringify(o.m),
      stay =
        mine.length > 0 &&
        mine.every(p => p.on) &&
        (same || !c.roll) &&
        now.filter(s => s.piece.order === o.id).every(s => check(s.o, s.piece.id, c, now) === 'ok')
    const next = stay ? mine : (found ?? arrange(piecesFor(o), all, c, shapes(others, all)))
    const changed: Record<string, Board> = { [id]: { ...b, orders: all, pieces: [...others, ...next] } }
    if (from && from !== id && boards[from]) changed[from] = without(boards[from], o.id)
    send({ type: 'boards', boards: changed, cloth: id })
    keepFlow({ draft: { order: o, on: id } })
    setSel(null)
    setSettle(null)
    const whole = next.every(p => p.on)
    setSay(whole ? t('say.placed', { name: nameOf(o) }) : t('say.partly', { name: nameOf(o) }))
    play(whole ? 'paper' : 'wrong')
    go('layout')
  }
  /** What "Place only the pieces that fit" would place. Only worked out when the whole garment doesn't fit. */
  const partly = useMemo(
    () =>
      !sizing || result === undefined || result?.whole
        ? null
        : (result?.pieces ?? arrange(piecesFor(sizing.order), [...rest.orders, sizing.order], cloth, fixed)),
    [sizing?.order, result, rest, cloth, fixed],
  )
  const placeDraft = () => draft && placeOn(cloth.id, draft.order, draft.on, result?.pieces ?? partly ?? undefined)
  /** Looks through the saved cloth pieces for one this garment fits. */
  const findCloth = (o: Order, on: string | null) => {
    keepFlow({ flow: 'order', draft: { order: o, on } })
    go('cloth')
  }
  /** Searches for the best layout of everything on this cloth, showing each improvement as it's found. */
  const tidy = () => {
    setSel(null)
    setSettle(null)
    setStage('thinking')
    setTries(0)
    setSay('')
    const items = pieces.map(p => toItem(p, orders))
    let best: Layout | null = null,
      count = 0,
      over = false
    const finish = () => {
      if (over) return
      over = true
      halt.current = null
      setStage('plan')
      setLive(null)
      if (!best) {
        setSay(t('say.stopped'))
        return
      }
      // Never swap a good hand-made layout for a worse one.
      const now = shapes(pieces, orders),
        tidyNow = now.every(
          s =>
            check(s.o, s.piece.id, cloth, now) === 'ok' &&
            !wrongWayUp(s.piece, cloth) &&
            onGrain(s.piece, cloth, partOf(s.piece, orders).anyWay),
        )
      const mine = tidyNow ? nester(cloth, items, []).rate(pieces) : null,
        tried = t('say.tried', { n: count.toLocaleString('en-IN') })
      if (mine && mine.value >= best.value - 0.02) {
        setSay(`${tried} ${t('say.best')}`)
        return
      }
      const next = settleInto(pieces, best.spots),
        gone = next.filter(p => !p.on)
      save({ pieces: next })
      setSay(
        gone.length
          ? `${tried} ${t('say.noroom', { what: missing(gone, orders) })}`
          : cloth.roll
            ? `${tried} ${t('say.needs', { m: toBuy(shapes(next, orders), cloth).toFixed(2) })}`
            : `${tried} ${t('say.allfit')}`,
      )
    }
    const stop = think(cloth, items, s => {
      count = Math.max(count, s.tries)
      setTries(count)
      if (s.best) {
        if (best) play('better')
        best = s.best
        setLive(settleInto(pieces, s.best.spots))
      }
      if (s.done) finish()
    })
    halt.current = () => {
      stop()
      finish()
    }
  }
  useEffect(() => () => halt.current?.(), [])
  const facing = (on: boolean) => {
    const c = oneWayOf(cloth.roll ? rollOf(board.width) : lib.cloths.find(q => q.id === cloth.id)!, on)
    save({ oneWay: on, pieces: on ? arrange(pieces, orders, c) : pieces })
    setSettle(null)
    setSay(t(on ? 'say.oneway' : 'say.eitherway'))
  }
  const drop = (o: Order) => {
    save(without(board, o.id))
    if (draft?.order.id === o.id) keepFlow({ draft: null })
    setSel(null)
    setSay(t('say.removed', { name: nameOf(o) }))
  }
  const clear = () => {
    save({ orders: [], pieces: [] })
    setSel(null)
    setSettle(null)
    setSay(t('say.cleared'))
  }
  const dropPattern = (id: string) => {
    if (Object.values(boards).some(b => b.orders.some(o => o.garment === id))) {
      setSay(t('say.busy', { name: garmentName(id) }))
      return
    }
    setSay(t('say.deleted', { name: garmentName(id) }))
    lib.dropPattern(id)
  }
  /** Keyboard route for a waiting piece: puts it in the middle of the cloth, ready for the arrow keys. */
  const placeByKey = (p: Piece) => {
    const b = bounds(cloth.edge ?? cloth.poly)
    const at = cloth.roll ? { x: view.edge / 2, y: clothW / 2 } : { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }
    const to = { ...p, ...at, rot: cloth.grain, on: true }
    put(to)
    setSel(to.id)
    setSay(`${tell(to, check(outline(to, orders), to.id, cloth, shapes(pieces, orders)))} ${t('say.arrows')}`)
  }
  const width = (w: number) => {
    save({ width: w, pieces: arrange(pieces, orders, oneWayOf(rollOf(w), board.oneWay)) })
    setSettle(null)
    setSay(t('say.width', { w: rollWidth(w) }))
  }

  // ---- Dragging: one set of window listeners serves the ticket and the mat ----
  const grab = (e: React.PointerEvent, piece: Piece, fresh: boolean) => {
    if (!hands || e.button) return
    const c = toCm(e)
    setSettle(null)
    if (!fresh) setSel(piece.id)
    setDrag({
      piece: fresh ? { ...piece, rot: cloth.grain } : piece,
      fresh,
      moved: false,
      dx: fresh ? 0 : piece.x - c.x,
      dy: fresh ? 0 : piece.y - c.y,
      sx: e.clientX,
      sy: e.clientY,
    })
  }
  const tell = (p: Piece, s: Status) => {
    const kind = s === 'flaw' ? (cloth.flaws[0]?.kind ?? 'stain') : s
    return t(`piece.${kind}`, { name: pieceName(p, orders) })
  }
  const inReach = (p: Piece): Piece => {
    const w = cloth.roll ? view.edge : view.w,
      h = cloth.roll ? clothW : view.h
    return { ...p, x: Math.max(2, Math.min(w - 2, p.x)), y: Math.max(2, Math.min(h - 2, p.y)) }
  }
  const put = (p: Piece) => save({ pieces: pieces.map(q => (q.id === p.id ? p : q)) })
  useEffect(() => {
    if (!drag) return
    const move = (e: PointerEvent) => {
      const d = dragRef.current
      if (!d || (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6)) return
      const c = toCm(e),
        next = { ...d, moved: true, piece: { ...d.piece, x: c.x + d.dx, y: c.y + d.dy } }
      dragRef.current = next
      setDrag(next)
    }
    const up = (e: PointerEvent) => {
      const d = dragRef.current
      dragRef.current = null
      setDrag(null)
      if (!d) return
      if (!d.moved) {
        // A tap on a loose piece puts it in the middle of the cloth.
        if (d.fresh) placeByKey(d.piece)
        return
      }
      const r = svg.current!.getBoundingClientRect()
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
        if (!d.fresh) {
          put({ ...d.piece, on: false })
          setSel(null)
          setSay(t('piece.aside', { name: pieceName(d.piece, orders) }))
        }
        return
      }
      const rest = shapes(
          pieces.filter(p => p.id !== d.piece.id),
          orders,
        ),
        to = inReach(nudge({ ...d.piece, on: true }, orders, cloth, rest))
      put(to)
      setSel(to.id)
      if (to.x !== d.piece.x || to.y !== d.piece.y) setSettle({ id: to.id, dx: d.piece.x - to.x, dy: d.piece.y - to.y })
      const lands = check(outline(to, orders), to.id, cloth, rest)
      setSay(tell(to, lands))
      play(lands === 'ok' ? 'pin' : 'wrong')
    }
    const cancel = () => {
      dragRef.current = null
      setDrag(null)
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', cancel)
    return () => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', cancel)
    }
  }, [drag !== null, board, cloth, view])

  const change = (fn: (p: Piece) => Piece) => {
    if (!chosen || !hands) return
    const n = inReach(fn(chosen))
    setSettle(null)
    put(n)
    setSay(tell(n, check(outline(n, orders), n.id, cloth, shapes(pieces, orders))))
  }
  const turn = (by: number) => change(p => ({ ...p, rot: p.rot + by }))
  const aside = () => {
    if (chosen) {
      put({ ...chosen, on: false })
      setSel(null)
      setSay(t('piece.aside', { name: pieceName(chosen, orders) }))
    }
  }
  const rewind = (type: 'undo' | 'redo') => {
    send({ type })
    setSettle(null)
    setSay(t(type === 'undo' ? 'say.undone' : 'say.redone'))
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!hands || ask || (e.target as Element).closest('input')) return
      const k = e.key.toLowerCase(),
        d = e.shiftKey ? 2 : 0.5
      if ((e.metaKey || e.ctrlKey) && (k === 'z' || k === 'y')) {
        e.preventDefault()
        rewind(k === 'y' || e.shiftKey ? 'redo' : 'undo')
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey || !chosen) return
      const arrows: Record<string, [number, number]> = {
        arrowleft: [-d, 0],
        arrowright: [d, 0],
        arrowup: [0, -d],
        arrowdown: [0, d],
      }
      if (arrows[k]) change(p => ({ ...p, x: p.x + arrows[k][0], y: p.y + arrows[k][1] }))
      else if (k === 'r') turn(e.shiftKey ? -15 : 15)
      else if (k === 'f') change(p => ({ ...p, flip: !p.flip }))
      else if (k === 'delete' || k === 'backspace') aside()
      else if (k === 'escape') setSel(null)
      else return
      e.preventDefault()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })

  // ---- Chalk draws itself around each new cloth ----
  const matUp = !!step && step !== 'cloth' && !(step !== 'layout' && step !== 'cut' && flow === 'order')
  useLayoutEffect(() => {
    if (!matUp) return
    const t = gsap.fromTo(
      chalk.current,
      { strokeDashoffset: 1 },
      { strokeDashoffset: 0, duration: 1.5, ease: 'power1.inOut' },
    )
    return () => {
      t.progress(1).kill()
    }
  }, [cloth.id, matUp])
  useLayoutEffect(() => {
    if (!matUp || !svg.current) return
    const read = () => {
      const a = svg.current?.getScreenCTM()?.a
      if (a) setPx(a)
    }
    read()
    const ro = new ResizeObserver(read)
    ro.observe(svg.current)
    return () => ro.disconnect()
  }, [matUp, view])
  // Printing or a reload takes the mat away. When it returns, a cloth that was cut must still look cut.
  useLayoutEffect(() => {
    if (!matUp || stage !== 'cut') return
    for (const { piece } of toCut) {
      gsap.set(svg.current!.querySelector(`[data-hole="${piece.id}"]`), { attr: { opacity: 1 } })
      gsap.set(svg.current!.querySelector(`[data-id="${piece.id}"]`), { x: 1.1 * view.u, y: -1.6 * view.u })
    }
    gsap.set(tape.current, { attr: { width: tapeOut } })
  }, [matUp])

  // ---- The cut: scissors, then pieces lift, then the tape pulls out ----
  const cut = () => {
    setSel(null)
    setSettle(null)
    setStage('cutting')
    setSay(t('say.cutting'))
    const s = blades.current!,
      each = Math.min(0.9, 6 / toCut.length),
      u = view.u
    const tl = gsap.timeline({
      onComplete: () => {
        setStage('cut')
        setSay(tn('say.cut', toCut.length))
      },
    })
    const wide = { a: 16 },
      halves = s.querySelectorAll<SVGGElement>('.blade')
    const snip = gsap.to(wide, {
      a: 2,
      duration: 0.11,
      repeat: -1,
      yoyo: true,
      onRepeat: function (this: gsap.core.Tween) {
        if (this.iteration() % 2) play('snip')
      },
      onUpdate: () => halves.forEach(b => b.setAttribute('transform', `rotate(${+b.dataset.s! * wide.a})`)),
    })
    tl.set(s, { attr: { visibility: 'visible' } })
    for (const { piece, o } of toCut) {
      const k = { t: 0 }
      tl.to(k, {
        t: 1,
        duration: each,
        ease: 'none',
        onUpdate: () => {
          const a = pointAlong(o, k.t)
          s.setAttribute('transform', `translate(${a.x} ${a.y}) rotate(${a.angle}) scale(${u})`)
        },
      })
      tl.set(svg.current!.querySelector(`[data-hole="${piece.id}"]`), { attr: { opacity: 1 } })
      tl.to(svg.current!.querySelector(`[data-id="${piece.id}"]`), {
        x: 1.1 * u,
        y: -1.6 * u,
        duration: 0.22,
        ease: 'back.out(3)',
        onStart: () => play('lift'),
      })
    }
    tl.set(s, { attr: { visibility: 'hidden' } }).call(() => {
      snip.kill()
    })
    tl.fromTo(
      tape.current,
      { attr: { width: 0 } },
      {
        attr: { width: tapeOut },
        duration: 0.9,
        ease: 'power2.out',
        onStart: () => play('tape'),
      },
    )
    cutting.current = tl
  }
  const uncut = () => {
    cutting.current?.kill()
    // The mat isn't there when leaving from the print screen.
    if (svg.current) {
      gsap.set(svg.current.querySelectorAll('.piece'), { clearProps: 'all', attr: { transform: '' } })
      gsap.set(svg.current.querySelectorAll('[data-hole]'), { attr: { opacity: 0 } })
      gsap.set(tape.current, { attr: { width: 0 } })
      blades.current?.setAttribute('visibility', 'hidden')
    }
    setStage('plan')
    setSay(t('say.uncut'))
  }
  function nameOfCloth(id: string) {
    const c = lib.cloths.find(c => c.id === id)
    return id === 'roll' ? t('cloth.new') : c && clothName(c)
  }
  const removeCloth = (id: string) => {
    const next = lib.cloths.find(c => c.id !== id)?.id ?? 'roll'
    void lib.dropScrap(id)
    send({ type: 'forget', id, next: id === cloth.id ? next : cloth.id })
    if (draft?.on === id) keepFlow({ draft: null })
    setSel(null)
  }
  /** After a real cut: swaps the cloth for the pieces that are left of it. */
  const keepLeft = async (then?: () => void) => {
    const cutting = orders.filter(o => whole.has(o.id) || also.includes(o.id)),
      // Garments that weren't cut go on waiting, on whatever is left.
      left = orders.filter(o => !cutting.includes(o)),
      outs = toCut.map(s => s.o),
      from = lib.scraps.find(s => s.id === cloth.id),
      info = from ?? SAMPLES[cloth.id] ?? { colour: 'blue' },
      stem = (cloth.roll ? t('left.cloth', { what: list(cutting.map(nameOf)) }) : clothName(cloth))
        .replace(/, (leftover|बचा हुआ).*$/, '')
        .slice(0, 24)
    const lefts = leftovers(cloth, outs, cutMetres * 100).slice(0, 8),
      what = list(cutting.map(orderName)).slice(0, 80),
      now = Date.now()
    const made = await Promise.all(
      lefts.map(async (l, i): Promise<MyScrap> => {
        const { go, edge, gaps } = moveAside(l, cloth.roll),
          s: MyScrap = {
            id: newId(),
            name: `${t('left.name', { name: stem })}${lefts.length > 1 ? ` ${i + 1}` : ''}`,
            edge,
            gaps,
            flaws: cloth.flaws.filter(f => inside(f.at, l.edge)).map(f => ({ ...f, at: go(f.at) })),
            kind: info.kind,
            colour: info.colour,
            place: info.place === 'Sample' ? undefined : info.place,
            added: now + lefts.length - i,
          }
        if (!cloth.photo) return { ...s, fabric: cloth.fabric }
        const b = bounds(l.edge),
          box = { x: b.x0 - 0.5, y: b.y0 - 0.5, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1 },
          [x, y] = go([box.x, box.y])
        return { ...s, img: await crop(cloth.photo.img, cloth.photo, box), box: { ...box, x, y } }
      }),
    )
    uncut()
    const kept = lib.addScraps(made, from?.id, { at: now, what, area: cutArea, scrap: !cloth.roll })
    const next = from ? (made[0]?.id ?? 'roll') : cloth.id
    if (from) send({ type: 'forget', id: from.id, next })
    if (!from || left.length) {
      const b = from ? (boards[next] ?? empty()) : { ...board, orders: [], pieces: [] },
        all = [...b.orders, ...left],
        waiting = left.flatMap(piecesFor)
      send({
        type: 'board',
        cloth: next,
        board: {
          ...b,
          orders: all,
          pieces: [
            ...b.pieces,
            ...(next === 'roll'
              ? arrange(waiting, all, oneWayOf(rollOf(b.width), b.oneWay), shapes(b.pieces, b.orders))
              : waiting),
          ],
        },
      })
    }
    setAlso([])
    setSel(null)
    keepFlow({ draft: null })
    if (!then) {
      base.current = 'home'
      setFresh({ fresh: made.map(m => m.id), hello: '' })
      go('pieces')
    }
    const ok = await kept,
      hello = [
        made.length ? tn('say.leftovers', made.length) : t('say.noleft'),
        from && t('say.usedup', { name: from.name }),
        left.length > 0 && t('say.leftout', { what: list(left.map(nameOf)) }),
        !ok && t('say.space'),
      ]
        .filter(Boolean)
        .join(' ')
    if (then) {
      then()
      setSay(hello)
    } else setFresh({ fresh: made.map(m => m.id), hello })
  }
  /** Every way off the table goes through here, so a cut cloth is never lost without asking. */
  const leave = (go: () => void) => {
    if (stage === 'cut') {
      setAsk(() => go)
      return
    }
    halt.current?.()
    if (stage === 'cutting') uncut()
    go()
  }
  // The browser's own Back button asks too.
  useEffect(() => {
    setGuard(to => {
      if (stage === 'cut' && to !== 'cut' && to !== 'print') {
        leave(() => go(to))
        return false
      }
      if (stage === 'cutting') uncut()
      if (stage === 'thinking') halt.current?.()
      return true
    })
    return () => setGuard(null)
  })
  /** Puts a cloth on the table and opens the step that comes next for it. */
  const goTo = (id: string, name: string) => {
    setSel(null)
    setSettle(null)
    if (id !== cloth.id) send({ type: 'cloth', id })
    keepFlow({ flow: id === 'roll' ? 'new' : 'scrap' })
    if (id === 'roll') go('cloth')
    else {
      go(boards[id]?.orders.length ? 'layout' : 'garment')
      // The cloth itself is in view, so this is only read out.
      setSay('')
      announce(t('say.cloth', { name }), true)
    }
  }
  const addMore = () => {
    keepFlow({ flow: 'scrap', draft: null })
    go('garment')
  }
  const openPieces = () =>
    leave(() => {
      setFresh({ fresh: [], hello: '' })
      go('pieces')
    })
  const goBack = () => {
    const b = step && before(flow, step)
    leave(() => {
      // From the layout, "Size" can only be shown for a garment that is still there.
      if (step === 'layout' && !orders.some(o => o.id === draft?.order.id)) goBackTo('garment')
      else goBackTo(b ?? 'home')
    })
  }
  const start = (f: Flow) => {
    keepFlow({ flow: f, ...(f === 'order' ? { draft: null } : {}) })
    if (f === 'new' && !cloth.roll) send({ type: 'cloth', id: 'roll' })
    go(f === 'order' ? 'garment' : 'cloth')
  }
  /** The work to go on with: this cloth if anything is on it, or else another that has something. */
  const lastId = orders.length ? cloth.id : Object.keys(boards).find(i => boards[i].orders.length && nameOfCloth(i)),
    last = lastId
      ? {
          what: t('home.last', {
            what: list(boards[lastId].orders.map(nameOf)),
            cloth: nameOfCloth(lastId)!,
          }),
          go: () => {
            if (lastId !== cloth.id) send({ type: 'cloth', id: lastId })
            keepFlow({ flow: lastId === 'roll' ? 'new' : 'scrap' })
            go('layout')
          },
        }
      : null

  const mat = () => (
    <main>
      <svg
        ref={svg}
        className={`mat ${stage}`}
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        role="group"
        aria-label={t('mat.label', { cloth: clothName(cloth) })}
        onPointerDown={e => {
          if (!(e.target as Element).closest('.piece')) setSel(null)
        }}
      >
        <Fabrics cloths={lib.cloths} />
        <mask id="reveal" maskUnits="userSpaceOnUse" x="-50" y="-50" width="1000" height="400">
          <path
            ref={chalk}
            d={clothD}
            pathLength={1}
            fill="none"
            stroke="#fff"
            strokeWidth={5 * view.u}
            strokeDasharray="1 1"
          />
        </mask>
        <path d={clothD} fillRule="evenodd" fill="#062d25" transform={`translate(${1.2 * view.u} ${1.7 * view.u})`} />
        <path d={clothD} fillRule="evenodd" fill={`url(#${cloth.fabric})`} />
        <g mask="url(#reveal)">
          <path className="chalk" d={clothD} />
        </g>
        {cloth.flaws.map((f, i) => (
          <g key={i}>
            {!cloth.photo && f.kind === 'stain' ? (
              <ellipse cx={f.at[0]} cy={f.at[1]} rx={f.r * 0.6} ry={f.r * 0.75} fill="#6b3b2a" />
            ) : (
              f.kind === 'hole' && (
                <circle cx={f.at[0]} cy={f.at[1]} r={f.r * 0.75} fill="#0d5a48" stroke="#062d25" strokeWidth=".5" />
              )
            )}
            <circle className="flaw" cx={f.at[0]} cy={f.at[1]} r={f.r} />
          </g>
        ))}
        {cloth.roll && (
          <>
            <g transform={`translate(${view.edge} 0)`}>
              <Bolt h={clothW} u={view.u} />
            </g>
            {metres > 0 && (
              <path className="cutline" d={`M${metres * 100} ${-2.5 * view.u}V${clothW + 2.5 * view.u}`} />
            )}
          </>
        )}
        {laid.map(s => (
          <path
            key={s.piece.id}
            data-hole={s.piece.id}
            d={toPath(s.o)}
            fill="#062d25"
            opacity="0"
            pointerEvents="none"
          />
        ))}
        {laid.map(({ piece: p, o }, i) => (
          <PieceView
            key={p.id}
            p={p}
            part={partOf(p, seen.orders)}
            name={pieceName(p, seen.orders)}
            world={o}
            u={view.u}
            type={type}
            grain={cloth.grain}
            status={status[p.id]}
            selected={sel === p.id && hands}
            dim={!!sizing && seen.orders.length > 1 && p.order !== sizing.order.id}
            held={drag?.piece.id === p.id && drag.moved}
            order={i}
            from={settle?.id === p.id ? settle : undefined}
            onDown={e => grab(e, p, false)}
            onFocus={() => hands && setSel(p.id)}
          />
        ))}
        <Scissors ref={blades} />
        <clipPath id="pull">
          <rect ref={tape} x={tapeX} y={tapeY} width="0" height={5 * view.u} />
        </clipPath>
        <g clipPath="url(#pull)">
          <rect x={tapeX} y={tapeY} width={tapeLen} height={5 * view.u} fill="#ffd02e" />
          {marks.ticks.map(m => (
            <path
              key={m.at}
              d={`M${tapeX + m.at} ${tapeY}v${(m.big ? 2.4 : 1.2) * view.u}`}
              stroke="#17231f"
              strokeWidth={0.25 * view.u}
            />
          ))}
          {marks.labels.map(m => (
            <text
              key={m.at}
              className="tapenum"
              style={{ fontSize: `${tapeType}px` }}
              x={tapeX + m.at - 0.5 * view.u}
              y={tapeY + 4.4 * view.u}
            >
              {m.text}
            </text>
          ))}
        </g>
      </svg>
      {step === 'layout' && (
        <div className="tools" role="toolbar" aria-label={t('tools.table')}>
          {stage === 'thinking' ? (
            <button className="tidy" onClick={() => halt.current?.()}>
              {t('tools.stop')}
            </button>
          ) : (
            <button className="tidy" disabled={!pieces.length} onClick={tidy}>
              {t('tools.fit')}
            </button>
          )}
          <button disabled={!canUndo || !plan} onClick={() => rewind('undo')}>
            {t('tools.undo')}
          </button>
          <Menu className="up" label={t('tools.more')} name={t('tools.more')}>
            <button disabled={!chosen || !plan} onClick={() => turn(180)}>
              {t('tools.half')}
            </button>
            {!chosen && <small>{t('tools.half.how')}</small>}
            <button disabled={!canRedo || !plan} onClick={() => rewind('redo')}>
              {t('tools.redo')}
            </button>
          </Menu>
        </div>
      )}
      {hands && chosen && !drag?.moved && (
        <PieceTools
          svg={svg}
          name={pieceName(chosen, orders)}
          world={laid.find(s => s.piece.id === chosen.id)?.o ?? outline(chosen, orders)}
          onTurn={turn}
          onFlip={() => change(p => ({ ...p, flip: !p.flip }))}
          onRemove={aside}
        />
      )}
      {stage === 'thinking' ? (
        <p className="say">
          <span className="stitching">
            <svg viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true">
              <path d="M2 6H198" />
            </svg>
            {tries ? t('tools.tried', { n: tries.toLocaleString('en-IN') }) : t('tools.trying')}
          </span>
        </p>
      ) : (
        <p className="say told">{say}</p>
      )}
    </main>
  )
  /** What the Listen button says on this step. */
  const aloud =
    step === 'cloth'
      ? t(flow === 'order' ? 'listen.match' : flow === 'new' ? 'listen.width' : 'listen.cloth')
      : step === 'size' && flow !== 'order' && result !== undefined
        ? `${t('listen.size')} ${t(result?.whole ? 'listen.size.yes' : 'listen.size.no')}`
        : step === 'cut'
          ? t(stage === 'cut' ? 'listen.cut.done' : 'listen.cut')
          : step
            ? t(`listen.${step}`)
            : ''
  const screen = () => {
    const top = (
      <TopBar
        busy={stage === 'cutting'}
        onNew={() => leave(() => goTo('roll', ''))}
        onStash={openPieces}
        onScan={() => leave(() => go('scan'))}
        onPattern={() => leave(() => go('pattern'))}
        onAbout={() => leave(() => go('about'))}
        home={() => leave(() => go('home'))}
      />
    )
    if (place === 'home')
      return (
        <Home
          last={last}
          pieces={lib.cloths.length}
          onStart={start}
          onPieces={openPieces}
          onAbout={() => go('about')}
        />
      )
    if (place === 'pieces')
      return (
        <Stash
          lib={lib}
          boards={boards}
          fresh={fresh.fresh}
          hello={fresh.hello}
          book={book}
          writeBook={writeBook}
          onClose={back}
          onScan={() => go('scan')}
          onRemove={removeCloth}
          onOpen={id => goTo(id, nameOfCloth(id)!)}
          onUse={(id, o, next) => {
            keepFlow({ flow: 'scrap' })
            placeOn(id, o, null, next)
          }}
        />
      )
    if (place === 'print')
      return <Print board={board} cloth={cloth} cut={base.current === 'cut' ? also : []} onClose={back} />
    if (place === 'scan' || place === 'pattern')
      return (
        <Scan
          key={place}
          kind={place === 'scan' ? 'scrap' : 'pattern'}
          patterns={lib.patterns}
          busyIds={Object.values(boards).flatMap(b => b.orders.map(o => o.garment))}
          onCancel={back}
          onScrap={async s => {
            const colour = s.img && (await colourOf(s.img)),
              kept = lib.addScraps([{ ...s, colour: colour || undefined, added: Date.now() }])
            goTo(s.id, s.name)
            setSay(
              (await kept) ? t('say.saved', { name: s.name }) : `${t('say.cloth', { name: s.name })} ${t('say.space')}`,
            )
          }}
          onPattern={async p => {
            const kept = lib.putPattern(p)
            back()
            setSay(`${t('say.pattern', { name: p.name })}${(await kept) ? '' : ` ${t('say.space')}`}`)
          }}
        />
      )
    if (step === 'cloth' && flow === 'order' && draft)
      return (
        <Stash
          head={
            <>
              {top}
              <FlowSteps flow={flow} step={step} say={aloud} />
            </>
          }
          order={draft.order}
          lib={lib}
          boards={boards}
          fresh={[]}
          hello=""
          book={book}
          writeBook={writeBook}
          onClose={goBack}
          onScan={() => go('scan')}
          onRemove={removeCloth}
          onOpen={() => {}}
          onNew={() => placeOn('roll', draft.order, draft.on)}
          onUse={(id, o, next) => placeOn(id, o, draft.on, next)}
        />
      )
    if (step === 'cloth') {
      const own = !cloth.roll
      return (
        <div className="app solo">
          {top}
          <FlowSteps flow={flow} step={step} say={aloud} />
          {flow === 'new' ? (
            <WidthStep width={board.width} onWidth={width} />
          ) : (
            <ClothStep cloths={lib.cloths} current={cloth.id} onPick={c => goTo(c.id, clothName(c))} />
          )}
          <Bar onBack={goBack}>
            {flow === 'new' ? (
              <button className="go" onClick={() => go('garment')}>
                {t('step.next.garment')}
              </button>
            ) : (
              <>
                {own && (
                  <button className="alt" data-tour="scan" onClick={() => go('scan')}>
                    {t('cloth.scan.another')}
                  </button>
                )}
                <button
                  className="go"
                  data-tour={own ? undefined : 'scan'}
                  onClick={() => (own ? goTo(cloth.id, clothName(cloth)) : go('scan'))}
                >
                  {own ? t('cloth.use', { name: clothName(cloth) }) : t('cloth.scan')}
                </button>
              </>
            )}
          </Bar>
        </div>
      )
    }
    const ways: Ways = {
      smaller: draft ? smallerOf(draft.order, sizeFits.got, sizeFits.busy) : null,
      onSmaller: s => size(sizeOf(garment(draft!.order.garment), s), s),
      onOther: () => (cloth.roll ? go('cloth') : findCloth(draft!.order, draft!.on)),
      onNew: () => {
        send({ type: 'cloth', id: 'roll' })
        keepFlow({ flow: 'new' })
      },
    }
    return (
      <div className={`app step-${step} ${matUp ? '' : 'solo'}`}>
        {top}
        <FlowSteps flow={flow} step={step!} say={aloud} />
        {step === 'garment' && (
          <aside className="drawer" aria-label={t('garment.title')}>
            <GarmentList
              cloth={flow === 'order' ? null : cloth}
              orders={orders}
              laid={resting}
              onPick={pick}
              onClear={clear}
              onScan={() => go('pattern')}
              onDrop={dropPattern}
            />
          </aside>
        )}
        {step === 'size' && draft && (
          <aside className="drawer" aria-label={t('size.title')}>
            <SizeSheet
              key={draft.order.id}
              order={draft.order}
              cloth={flow === 'order' ? null : cloth}
              sizes={sizeFits.got}
              result={result}
              metres={metres}
              ways={ways}
              placed={orders.some(o => o.id === draft.order.id)}
              book={book}
              onSize={size}
              onKeep={who => {
                keep(who, draft.order.garment, draft.order.m)
                size(draft.order.m, draft.order.size, who)
                setSay(t('say.kept', { who }))
              }}
              onForget={who => {
                forget(who)
                setSay(t('say.forgot', { who }))
              }}
              some={!!partly?.some(p => p.on)}
              onAnyway={placeDraft}
              onGarment={() => goBackTo('garment')}
              onRemove={() => {
                drop(draft.order)
                go('layout')
              }}
            />
          </aside>
        )}
        {matUp && mat()}
        {step === 'layout' && (
          <Ticket
            key={cloth.id}
            {...{ cloth, board, stage, metres, used, rowsNeed, waiting, bad, offGrain, upside, status, troubleOf }}
            mine={lib.scraps.some(s => s.id === cloth.id)}
            away={!!drag?.fresh && drag.moved}
            onEdit={id => edit(orders.find(o => o.id === id)!)}
            onAdd={addMore}
            onClear={clear}
            onWidth={width}
            onFacing={facing}
            onGrab={(e, p) => grab(e, p, true)}
            onPlace={placeByKey}
            onPrint={() => {
              setSel(null)
              go('print')
            }}
            onDelete={() => {
              const name = clothName(cloth)
              removeCloth(cloth.id)
              go('home')
              setSay(t('say.deleted', { name }))
            }}
          />
        )}
        {step === 'cut' && (
          <CutSummary
            {...{ board, cloth, stage, whole, also }}
            ready={id => good.filter(s => s.piece.order === id).length}
            onAlso={(id, on) => setAlso(on ? [...also, id] : also.filter(q => q !== id))}
            used={cutUsed}
            metres={cutMetres}
            mine={lib.scraps.some(s => s.id === cloth.id)}
            onPrint={() => go('print')}
            onUncut={uncut}
          />
        )}
        <Bar onBack={goBack} backOff={stage === 'cutting'}>
          {step === 'garment' ? (
            orders.length > 0 && flow !== 'order' ? (
              <button className="go" onClick={() => go('layout')}>
                {t('step.next.layout')}
              </button>
            ) : (
              <button className="go" disabled={!draft} onClick={() => go('size')}>
                {draft ? t('step.next.size', { name: nameOf(draft.order) }) : t('garment.tap')}
              </button>
            )
          ) : step === 'size' && draft ? (
            flow === 'order' ? (
              <button className="go" data-tour="place" onClick={() => go('cloth')}>
                {t('size.find')}
              </button>
            ) : result === undefined || result?.whole ? (
              <button className="go" data-tour="place" disabled={!result} onClick={placeDraft}>
                {t(orders.some(o => o.id === draft.order.id) ? 'size.update' : 'size.place')}
              </button>
            ) : ways.smaller ? (
              <button className="go" onClick={() => ways.onSmaller(ways.smaller!)}>
                {t('way.smaller', { size: sizeWord(ways.smaller) })}
              </button>
            ) : (
              <button className="go" onClick={cloth.roll ? ways.onOther : ways.onNew}>
                {t(cloth.roll ? 'way.wider' : 'way.new')}
              </button>
            )
          ) : step === 'cut' ? (
            stage === 'cut' ? (
              <button className="go" onClick={() => void keepLeft()}>
                {t('cut.save')}
              </button>
            ) : (
              <button className="go" disabled={!plan || !toCut.length} onClick={cut}>
                {t(stage === 'cutting' ? 'cut.cutting' : 'cut.go')}
              </button>
            )
          ) : orders.length ? (
            <button
              className="go"
              disabled={!plan}
              onClick={() => {
                setSel(null)
                go('cut')
              }}
            >
              {t('step.next.cut')}
            </button>
          ) : (
            <button className="go" onClick={addMore}>
              {t('layout.first')}
            </button>
          )}
        </Bar>
      </div>
    )
  }
  /** Which set of first-visit tips belongs to what is on screen now. */
  const tips: Screen | null =
    place === 'home'
      ? 'home'
      : step === 'cloth'
        ? flow === 'order'
          ? 'match'
          : flow === 'new'
            ? 'width'
            : 'cloth'
        : step === 'garment'
          ? flow === 'order' || cloth.roll
            ? 'any'
            : 'garment'
          : step === 'cut' && stage === 'cut'
            ? null
            : step
  return (
    <>
      {screen()}
      {tips && !ask && <Tour key={tips} screen={tips} />}
      {ask && (
        <AskSave
          onSave={() => {
            setAsk(null)
            void keepLeft(ask)
          }}
          onDont={() => {
            setAsk(null)
            uncut()
            ask()
          }}
          onCancel={() => setAsk(null)}
        />
      )}
    </>
  )
}
