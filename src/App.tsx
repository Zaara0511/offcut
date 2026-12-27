import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { Bolt, Fabrics, Scissors } from './art'
import { Board, Order, Piece, newId, oneWayOf, partOf, piecesFor, rollOf } from './data'
import { GarmentList, SizeSheet, Unit } from './Drawer'
import { Measures, garment, inWords } from './garments'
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
import Ticket from './Ticket'
import TopBar from './TopBar'
import { list, missing, nameOf } from './words'
import Print from './Print'
import { settle as moveAside, leftovers } from './leftovers'
import { crop } from './photo'
import { orderName } from './sheets'
import { play } from './sound'
import Stash, { clothPath, colourOf } from './Stash'
import { Idea } from './recommend'
import Scan, { ScanKind } from './Scan'
import { makeOrder, useBook, useTable } from './store'
import { think } from './think'
import { AskSave } from './Ask'
import { announce, hideToast } from './toast'

const still = matchMedia('(prefers-reduced-motion: reduce)').matches
if (still) gsap.globalTimeline.timeScale(1000)
type Drag = { piece: Piece; fresh: boolean; moved: boolean; dx: number; dy: number; sx: number; sy: number }

export default function App({ startScan = false, home }: { startScan?: boolean; home: () => void }) {
  const lib = useLibrary()
  const { cloth, board, boards, roll, canUndo, canRedo, send } = useTable(lib.cloths)
  const [scan, setScan] = useState<ScanKind | null>(startScan ? 'scrap' : null),
    [printing, setPrinting] = useState(false),
    [stash, setStash] = useState<{ fresh: string[]; hello: string } | null>(null)
  const { orders, pieces } = board
  const { book, write: writeBook, keep, forget } = useBook()
  const [sel, setSel] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [unit, setUnit] = useState<Unit>('in')
  const [drag, setDrag] = useState<Drag | null>(null)
  const [settle, setSettle] = useState<{ id: string; dx: number; dy: number } | null>(null)
  const [stage, setStage] = useState<'plan' | 'thinking' | 'cutting' | 'cut'>('plan')
  /** The best layout so far while the engine is searching, and how many it has tried. */
  const [live, setLive] = useState<Piece[] | null>(null),
    [tries, setTries] = useState(0)
  const halt = useRef<(() => void) | null>(null)
  const [say, write] = useState('Pick a garment, then change its size to suit your customer.')
  const setSay = useCallback((text: string) => {
    write(text)
    if (text) announce(text)
    else hideToast()
  }, [])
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
    current = orders.find(o => o.id === open)

  // While dragging, show the piece under the finger in place of its saved position.
  const laid = useMemo(
    () =>
      shapes(
        drag?.moved ? [...pieces.filter(p => p.id !== drag.piece.id), { ...drag.piece, on: true }] : (live ?? pieces),
        orders,
      ),
    [pieces, live, orders, drag],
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
  const waiting = (live ?? pieces).filter(p => !p.on && p.id !== drag?.piece.id)
  const goodArea = good.reduce((t, s) => t + partOf(s.piece, orders).area, 0)
  const metres = cloth.roll ? toBuy(laid, cloth) : 0,
    clothW = cloth.roll ? board.width * 2.54 : 0
  const used = cloth.roll
    ? metres
      ? Math.round((goodArea / (metres * 100 * clothW)) * 100)
      : 0
    : Math.round((goodArea / cloth.area) * 100)
  const offGrain = good.filter(s => !onGrain(s.piece, cloth, partOf(s.piece, orders).anyWay)).length,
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
        live ? extent(shapes(live, orders), cloth) + 26 : 0,
      ),
      w = edge * 1.12 + 6,
      u = w / 100
    return { x: -4 * u, y: -5 * u, w: w + 1 * u, h: clothW + 16 * u, u, edge }
  }, [cloth, clothW, pieces, live, orders])
  const clothD = cloth.roll ? `M0 0H${view.edge}V${clothW}H0Z` : clothPath(cloth)
  const tapeY = cloth.roll ? clothW + 5 * view.u : view.h - 5 * view.u

  const save = useCallback(
    (next: Partial<Board>) => send({ type: 'board', board: { ...board, ...next } }),
    [send, board],
  )
  const toCm = (e: { clientX: number; clientY: number }) => {
    const m = svg.current!.getScreenCTM()!.inverse()
    return { x: e.clientX * m.a + m.e, y: e.clientY * m.d + m.f }
  }

  // ---- Garments ----
  const report = (o: Order, next: Piece[]) => {
    const off = next.filter(p => p.order === o.id && !p.on)
    return off.length ? `${nameOf(o)}: no room for ${missing(off, [o])}.` : `${nameOf(o)}: every piece fits.`
  }
  const add = (id: string, found?: Idea) => {
    // An idea arrives with the layout that proved it fits, so use that rather than working it out again.
    const o = found ? { ...found.order, id: newId() } : makeOrder(id),
      all = [...orders, o]
    const next = [
      ...pieces,
      ...(found
        ? found.pieces.map(p => ({ ...p, id: p.id.replace(found.order.id, o.id), order: o.id }))
        : arrange(piecesFor(o), all, cloth, shapes(pieces, orders))),
    ]
    save({ orders: all, pieces: next })
    setOpen(o.id)
    setSel(null)
    setSettle(null)
    setSay(report(o, next))
    play(next.some(p => p.order === o.id && !p.on) ? 'wrong' : 'paper')
  }
  /** Redraws one garment at a new size. Its pieces stay put if they still fit, and are laid again if not. */
  const resize = (o: Order, m: Measures, size: string, who = size ? '' : o.who) => {
    const all = orders.map(q => (q.id === o.id ? { ...o, m, size, who } : q)),
      mine = pieces.filter(p => p.order === o.id),
      others = pieces.filter(p => p.order !== o.id)
    const now = shapes(pieces, all),
      fits =
        !cloth.roll &&
        mine.every(p => p.on) &&
        now.filter(s => s.piece.order === o.id).every(s => check(s.o, s.piece.id, cloth, now) === 'ok')
    const again = fits ? mine : arrange(mine, all, cloth, shapes(others, all)),
      next = [...others, ...again]
    save({ orders: all, pieces: next })
    setSettle(null)
    setSay(report({ ...o, m }, next))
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
        setSay('Stopped. Nothing was moved.')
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
        tried = `Tried ${count.toLocaleString('en-IN')} layouts.`
      if (mine && mine.value >= best.value - 0.02) {
        setSay(`${tried} Yours is still the best.`)
        return
      }
      const next = settleInto(pieces, best.spots),
        gone = next.filter(p => !p.on)
      save({ pieces: next })
      setSay(
        gone.length
          ? `${tried} Still no room for ${missing(gone, orders)}.`
          : cloth.roll
            ? `${tried} This one needs ${toBuy(shapes(next, orders), cloth).toFixed(2)} m.`
            : `${tried} Every piece fits.`,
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
    setSay(on ? 'Every piece now faces the same way as the print.' : 'Pieces can lie either way up again.')
  }
  const drop = (o: Order) => {
    save({ orders: orders.filter(q => q.id !== o.id), pieces: pieces.filter(p => p.order !== o.id) })
    setOpen(null)
    setSel(null)
    setSay(`${nameOf(o)} removed. Undo brings it back.`)
  }
  const clear = () => {
    save({ orders: [], pieces: [] })
    setSel(null)
    setSettle(null)
    setSay('Cloth cleared. Undo brings everything back.')
  }
  const toRoll = () => {
    const c = oneWayOf(rollOf(roll.width), roll.oneWay),
      all = [
        ...roll.orders,
        ...orders
          .filter(o => pieces.some(p => p.order === o.id && !p.on))
          .filter(o => !roll.orders.some(q => q.id === o.id)),
      ]
    send({
      type: 'board',
      cloth: 'roll',
      board: { ...roll, orders: all, pieces: arrange(all.flatMap(piecesFor), all, c) },
    })
    setOpen(null)
    setSel(null)
    setSettle(null)
    setSay('Moved to new cloth from the roll.')
  }
  const dropPattern = (id: string) => {
    if (Object.values(boards).some(b => b.orders.some(o => o.garment === id))) {
      setSay(`${garment(id).name} is still on a cloth. Remove it there first.`)
      return
    }
    setSay(`${garment(id).name} deleted.`)
    lib.dropPattern(id)
  }
  /** Keyboard route for a waiting piece: puts it in the middle of the cloth, ready for the arrow keys. */
  const placeByKey = (p: Piece) => {
    const b = bounds(cloth.edge ?? cloth.poly)
    const at = cloth.roll ? { x: view.edge / 2, y: clothW / 2 } : { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }
    const to = { ...p, ...at, rot: cloth.grain, on: true }
    put(to)
    setSel(to.id)
    setSay(`${tell(to, check(outline(to, orders), to.id, cloth, shapes(pieces, orders)))} Move it with the arrow keys.`)
  }
  const width = (w: number) => {
    save({ width: w, pieces: arrange(pieces, orders, oneWayOf(rollOf(w), board.oneWay)) })
    setSettle(null)
    setSay(`Laid out on ${w} inch cloth.`)
  }

  // ---- Dragging: one set of window listeners serves the ticket and the mat ----
  const grab = (e: React.PointerEvent, piece: Piece, fresh: boolean) => {
    if (!plan || e.button) return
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
    const n = partOf(p, orders).name
    return s === 'ok'
      ? `${n} pinned.`
      : s === 'off'
        ? `${n} hangs off the cloth.`
        : s === 'flaw'
          ? `${n} covers a ${cloth.flaws[0]?.kind ?? 'mark'}.`
          : `${n} overlaps another piece.`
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
        if (d.fresh)
          setSay(
            `No room yet for the ${partOf(d.piece, orders).name.toLowerCase()}. Drag it onto the cloth to try it yourself.`,
          )
        return
      }
      const r = svg.current!.getBoundingClientRect()
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
        if (!d.fresh) {
          put({ ...d.piece, on: false })
          setSel(null)
          setSay(`${partOf(d.piece, orders).name} set aside.`)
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
    if (!chosen || !plan) return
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
      setSay(`${partOf(chosen, orders).name} set aside.`)
    }
  }
  const step = (type: 'undo' | 'redo') => {
    send({ type })
    setSettle(null)
    setSay(type === 'undo' ? 'Undone.' : 'Redone.')
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!plan || (e.target as Element).closest('input')) return
      const k = e.key.toLowerCase(),
        d = e.shiftKey ? 2 : 0.5
      if ((e.metaKey || e.ctrlKey) && (k === 'z' || k === 'y')) {
        e.preventDefault()
        step(k === 'y' || e.shiftKey ? 'redo' : 'undo')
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
  useLayoutEffect(() => {
    const t = gsap.fromTo(
      chalk.current,
      { strokeDashoffset: 1 },
      { strokeDashoffset: 0, duration: 1.5, ease: 'power1.inOut' },
    )
    return () => {
      t.progress(1).kill()
    }
  }, [cloth.id])

  // ---- The cut: scissors, then pieces lift, then the tape pulls out ----
  const cut = () => {
    setSel(null)
    setSettle(null)
    setStage('cutting')
    setSay('Cutting.')
    const s = blades.current!,
      each = Math.min(0.9, 6 / good.length),
      u = view.u
    const tl = gsap.timeline({
      onComplete: () => {
        setStage('cut')
        setSay(`Cut ${good.length} ${good.length === 1 ? 'piece' : 'pieces'}, using ${used}% of the cloth.`)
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
    for (const { piece, o } of good) {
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
        attr: { width: cloth.roll ? metres * 100 : used * u },
        duration: 0.9,
        ease: 'power2.out',
        onStart: () => play('tape'),
      },
    )
    cutting.current = tl
  }
  const uncut = () => {
    cutting.current?.kill()
    gsap.set(svg.current!.querySelectorAll('.piece'), { clearProps: 'all', attr: { transform: '' } })
    gsap.set(svg.current!.querySelectorAll('[data-hole]'), { attr: { opacity: 0 } })
    gsap.set(tape.current, { attr: { width: 0 } })
    setStage('plan')
    setSay('Pieces are back on the cloth.')
  }
  const removeCloth = (id: string) => {
    const next = lib.cloths.find(c => c.id !== id)?.id ?? 'roll'
    void lib.dropScrap(id)
    send({ type: 'forget', id, next: id === cloth.id ? next : cloth.id })
    setOpen(null)
    setSel(null)
  }
  /** After a real cut: swaps the cloth for the pieces that are left of it. */
  const keepLeft = async (then?: () => void) => {
    const outs = good.map(s => s.o),
      from = lib.scraps.find(s => s.id === cloth.id),
      info = from ?? SAMPLES[cloth.id] ?? { colour: 'blue' },
      base = (cloth.roll ? `${list(orders.map(nameOf))} cloth` : cloth.name).replace(/, leftover.*$/, '').slice(0, 24)
    const lefts = leftovers(cloth, outs, metres * 100).slice(0, 8),
      what = list(orders.map(orderName)).slice(0, 80),
      now = Date.now()
    const made = await Promise.all(
      lefts.map(async (l, i): Promise<MyScrap> => {
        const { go, edge, gaps } = moveAside(l, cloth.roll),
          s: MyScrap = {
            id: newId(),
            name: `${base}, leftover${lefts.length > 1 ? ` ${i + 1}` : ''}`,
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
    const kept = lib.addScraps(made, from?.id, { at: now, what, area: goodArea, scrap: !cloth.roll })
    if (from)
      send({ type: 'forget', id: from.id, next: made[0]?.id ?? lib.cloths.find(c => c.id !== from.id)?.id ?? 'roll' })
    else send({ type: 'board', board: { ...board, orders: [], pieces: [] } })
    setOpen(null)
    setSel(null)
    if (!then) setStash({ fresh: made.map(m => m.id), hello: '' })
    const ok = await kept,
      hello = `${made.length ? `Saved ${made.length} ${made.length === 1 ? 'leftover' : 'leftovers'}.` : 'Nothing big enough was left to keep.'}${from ? ` ${from.name} is used up.` : ''}${ok ? '' : ' This browser is out of space, so they last only until you close the page.'}`
    if (then) {
      then()
      setSay(hello)
    } else setStash({ fresh: made.map(m => m.id), hello })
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
  const goTo = (id: string, name: string) => {
    setSel(null)
    setOpen(null)
    setSettle(null)
    send({ type: 'cloth', id })
    setSay(id === 'roll' ? 'New cloth from the roll. Pick a garment to see how much to buy.' : `${name} on the table.`)
  }

  const tu = cloth.roll ? 1 : view.u,
    every = cloth.roll ? 20 : 10,
    tapeLen = cloth.roll ? view.edge : 100,
    ticks = cloth.roll ? 5 : 2
  if (stash)
    return (
      <Stash
        lib={lib}
        boards={boards}
        fresh={stash.fresh}
        hello={stash.hello}
        book={book}
        writeBook={writeBook}
        onClose={() => {
          setStash(null)
          setSay('Back at the table.')
        }}
        onScan={() => {
          setStash(null)
          setScan('scrap')
        }}
        onRemove={removeCloth}
        onOpen={id => {
          setStash(null)
          goTo(id, lib.cloths.find(c => c.id === id)!.name)
        }}
        onUse={(id, o, next) => {
          const b = boards[id] ?? { orders: [], pieces: [], width: 44 }
          send({ type: 'board', cloth: id, board: { ...b, orders: [...b.orders, o], pieces: [...b.pieces, ...next] } })
          setStash(null)
          setSel(null)
          setSettle(null)
          setOpen(o.id)
          setSay(report(o, next))
        }}
      />
    )
  if (printing)
    return (
      <Print
        board={board}
        cloth={cloth}
        onClose={() => {
          setPrinting(false)
          setSay('Back at the table.')
        }}
      />
    )
  if (scan)
    return (
      <Scan
        kind={scan}
        patterns={lib.patterns}
        busyIds={Object.values(boards).flatMap(b => b.orders.map(o => o.garment))}
        onCancel={() => setScan(null)}
        onScrap={async s => {
          const colour = s.img && (await colourOf(s.img)),
            kept = lib.addScraps([{ ...s, colour: colour || undefined, added: Date.now() }])
          setScan(null)
          goTo(s.id, s.name)
          setSay(
            (await kept)
              ? `${s.name} is on the table and saved in your stash.`
              : `${s.name} is on the table, but this browser is out of space, so it lasts only until you close the page.`,
          )
        }}
        onPattern={async p => {
          const kept = lib.putPattern(p)
          setScan(null)
          setSay(
            (await kept)
              ? `${p.name} saved. Find it under Mine.`
              : `${p.name} is ready under Mine, but this browser is out of space, so it lasts only until you close the page.`,
          )
        }}
      />
    )
  return (
    <div className="app">
      <TopBar
        cloths={lib.cloths}
        current={cloth.id}
        busy={stage === 'cutting'}
        onPick={(id, name) => {
          if (id !== cloth.id) leave(() => goTo(id, name))
          else setSay(id === 'roll' ? 'New cloth is already on the table.' : `${name} is already on the table.`)
        }}
        onStash={() => leave(() => setStash({ fresh: [], hello: '' }))}
        onScan={() => leave(() => setScan('scrap'))}
        home={() => leave(home)}
      />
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

      <aside className="drawer" aria-label="Garments and sizes">
        {current ? (
          <SizeSheet
            order={current}
            unit={unit}
            setUnit={setUnit}
            locked={!plan}
            book={book}
            onSize={(m, size, who) => resize(current, m, size, who)}
            onBack={() => setOpen(null)}
            onRemove={() => drop(current)}
            onKeep={who => {
              keep(who, current.garment, current.m)
              save({ orders: orders.map(o => (o.id === current.id ? { ...o, who } : o)) })
              setSay(`Saved ${who}'s ${inWords(garment(current.garment))} size on this device.`)
            }}
            onForget={who => {
              forget(who)
              setSay(`${who} deleted from your saved sizes.`)
            }}
          />
        ) : (
          <GarmentList
            locked={!plan}
            cloth={cloth}
            orders={orders}
            laid={resting}
            onPick={add}
            onClear={clear}
            onScan={() => setScan('pattern')}
            onDrop={dropPattern}
          />
        )}
      </aside>

      <main>
        <svg
          ref={svg}
          className={`mat ${stage}`}
          viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
          role="group"
          aria-label={`Cutting mat with ${cloth.name}`}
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
              part={partOf(p, orders)}
              world={o}
              u={view.u}
              grain={cloth.grain}
              status={status[p.id]}
              selected={sel === p.id && plan}
              dim={!!current && orders.length > 1 && p.order !== current.id}
              held={drag?.piece.id === p.id && drag.moved}
              order={i}
              from={settle?.id === p.id ? settle : undefined}
              onDown={e => grab(e, p, false)}
              onFocus={() => plan && setSel(p.id)}
            />
          ))}
          <Scissors ref={blades} />
          <clipPath id="pull">
            <rect ref={tape} x="0" y={tapeY} width="0" height={5 * view.u} />
          </clipPath>
          <g clipPath="url(#pull)">
            <rect y={tapeY} width={tapeLen * tu} height={5 * view.u} fill="#ffd02e" />
            {Array.from({ length: Math.ceil(tapeLen / ticks) }, (_, i) => (
              <path
                key={i}
                d={`M${i * ticks * tu} ${tapeY}v${(i * ticks) % every ? 1.2 * view.u : 2.4 * view.u}`}
                stroke="#17231f"
                strokeWidth={0.25 * view.u}
              />
            ))}
            {Array.from({ length: Math.floor(tapeLen / every) }, (_, i) => (
              <text
                key={i}
                className="tapenum"
                style={{ fontSize: `${2 * view.u}px` }}
                x={(i + 1) * every * tu - 0.5 * view.u}
                y={tapeY + 4.2 * view.u}
              >
                {(i + 1) * every}
              </text>
            ))}
          </g>
        </svg>
        <div className="tools" role="toolbar" aria-label="Table tools">
          {stage === 'thinking' ? (
            <button className="tidy" onClick={() => halt.current?.()}>
              Stop, use this one
            </button>
          ) : (
            <button className="tidy" disabled={!pieces.length || !plan} onClick={tidy}>
              Arrange for me
            </button>
          )}
          <i />
          <button disabled={!chosen || !plan} onClick={() => turn(-15)}>
            Turn left
          </button>
          <button disabled={!chosen || !plan} onClick={() => turn(15)}>
            Turn right
          </button>
          <button disabled={!chosen || !plan} onClick={() => turn(180)}>
            Half turn
          </button>
          <button disabled={!chosen || !plan} onClick={() => change(p => ({ ...p, flip: !p.flip }))}>
            Flip
          </button>
          <button disabled={!chosen || !plan} onClick={aside}>
            Set aside
          </button>
          <i />
          <button disabled={!canUndo || !plan} onClick={() => step('undo')}>
            Undo
          </button>
          <button disabled={!canRedo || !plan} onClick={() => step('redo')}>
            Redo
          </button>
        </div>
        {stage === 'thinking' ? (
          <p className="say">
            <span className="stitching">
              <svg viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true">
                <path d="M2 6H198" />
              </svg>
              {tries ? `Tried ${tries.toLocaleString('en-IN')} layouts` : 'Trying layouts'}
            </span>
          </p>
        ) : (
          <p className="say">{say}</p>
        )}
      </main>

      <Ticket
        key={cloth.id}
        {...{ cloth, board, stage, open, metres, used, rowsNeed, waiting, bad, offGrain, upside, status }}
        fits={good.length}
        mine={lib.scraps.some(s => s.id === cloth.id)}
        onOpen={setOpen}
        onWidth={width}
        onFacing={facing}
        onGrab={(e, p) => grab(e, p, true)}
        onPlace={placeByKey}
        onNewCloth={toRoll}
        onCut={cut}
        onUncut={uncut}
        onKeepLeft={() => void keepLeft()}
        onPrint={() => {
          if (stage === 'cut') uncut()
          setSel(null)
          setPrinting(true)
        }}
        onDelete={() => {
          const n = cloth.name
          removeCloth(cloth.id)
          setSay(`${n} deleted.`)
        }}
      />
    </div>
  )
}
