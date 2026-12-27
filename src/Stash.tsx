import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { Fabrics } from './art'
import { Board, Cloth, Order, Piece, newId, oneWayOf } from './data'
import { Measures, allGarments, garment, sizeOf } from './garments'
import { Pt, bounds, toPath } from './geometry'
import { outline, shapes } from './layout'
import { COLOURS, Info, KINDS, Library, SAMPLES, nameColour, tidy, useLibrary } from './library'
import { tryOrder } from './recommend'
import { prepareSaving, saveFile } from './save'
import { Book } from './store'
import { announce } from './toast'
import { t } from './i18n'
import { orderSize } from './sheets'
import { Bar } from './Steps'
import { fullName } from './words'

/** Outline with any cut-out places left open. Fill it with fillRule="evenodd". */
export const clothPath = (c: Cloth) => toPath(c.edge ?? c.poly) + (c.gaps ?? []).map(g => toPath(g)).join('')
const picture = async (src: string) => {
  const im = new Image()
  im.src = src
  await im.decode()
  return im
}
/** Looks at the middle of a scrap's photo and says what colour a person would call it. */
export async function colourOf(img: string): Promise<string | undefined> {
  try {
    const im = await picture(img),
      c = document.createElement('canvas')
    c.width = c.height = 24
    const x = c.getContext('2d')!
    x.drawImage(im, im.width * 0.25, im.height * 0.25, im.width * 0.5, im.height * 0.5, 0, 0, 24, 24)
    const d = x.getImageData(0, 0, 24, 24).data
    return nameColour(Array.from({ length: 576 }, (_, i) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]))
  } catch {
    return undefined
  }
}
type Result = { pieces: Piece[]; missing: Piece[]; snug: number; order: Order }
type Props = {
  /** Given in the guided flow: the garment to find a cloth for, and the step header to show. */
  order?: Order
  head?: React.ReactNode
  /** Uses new cloth instead. Guided flow only. */
  onNew?: () => void
  lib: ReturnType<typeof useLibrary>
  boards: Record<string, Board>
  fresh: string[]
  hello: string
  book: Book
  writeBook: (b: Book) => void
  onOpen: (id: string) => void
  onUse: (id: string, order: Order, pieces: Piece[]) => void
  onScan: () => void
  onClose: () => void
  onRemove: (id: string) => void
}
const metre = (cm2: number) => (cm2 / 1e4).toFixed(2)

export default function Stash({
  order: wanted,
  head: flowHead,
  onNew,
  lib,
  boards,
  fresh,
  hello,
  book,
  writeBook,
  onOpen,
  onUse,
  onScan,
  onClose,
  onRemove,
}: Props) {
  const [mode, setMode] = useState<'browse' | 'match'>(wanted ? 'match' : 'browse'),
    [find, setFind] = useState(''),
    [colour, setColour] = useState(''),
    [kind, setKind] = useState(''),
    [sort, setSort] = useState('new'),
    [pick, setPick] = useState<string | null>(null),
    [sure, setSure] = useState(false),
    [note, write] = useState(hello)
  const setNote = (s: string) => {
    write(s)
    if (s) announce(s)
  }
  const [g, setG] = useState(wanted?.garment ?? 'jhabla'),
    [size, setSize] = useState(wanted ? '' : garment('jhabla').start),
    [results, setResults] = useState<Record<string, Result | null>>({}),
    [left, setLeft] = useState(0)
  const line = useRef<HTMLUListElement>(null),
    head = useRef<HTMLHeadingElement>(null),
    card = useRef<HTMLElement>(null),
    [wide] = useState(() => matchMedia('(min-width: 900px)').matches)
  // On phones the details are above the list, so bring them into view.
  const showCard = () => {
    if (!wide) requestAnimationFrame(() => card.current?.scrollIntoView({ block: 'center' }))
  }
  const infoOf = (id: string): Info => SAMPLES[id] ?? lib.scraps.find(s => s.id === id) ?? {}
  useEffect(() => {
    prepareSaving()
    head.current?.focus()
  }, [])
  useEffect(() => {
    if (hello) setNote(hello)
  }, [hello])
  // Scraps saved before colours existed get one now.
  useEffect(() => {
    const todo = lib.scraps.filter(s => s.img && !s.colour)
    if (!todo.length) return
    let live = true
    Promise.all(todo.map(async s => [s.id, await colourOf(s.img!)] as const)).then(r => {
      if (live) lib.fillColours(Object.fromEntries(r.filter(q => q[1])) as Record<string, string>)
    })
    return () => {
      live = false
    }
  }, [])

  const words = find.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const shown = lib.cloths.filter(c => {
    const i = infoOf(c.id),
      hay = [c.name, i.kind, i.colour, i.place].join(' ').toLowerCase()
    return words.every(w => hay.includes(w)) && (!colour || i.colour === colour) && (!kind || i.kind === kind)
  })
  const ids = shown.map(c => c.id).join()
  const who = Object.keys(book).filter(n => book[n][g]),
    gm = garment(g),
    m: Measures = wanted
      ? wanted.m
      : size.startsWith('@')
        ? (book[size.slice(1)]?.[g] ?? sizeOf(gm, gm.start))
        : sizeOf(gm, size)
  // ---- Matching: tries the order on every scrap, one at a time so the page stays quick ----
  useEffect(() => {
    if (mode !== 'match') return
    let i = 0,
      timer = 0
    const got: Record<string, Result | null> = {},
      custom = size.startsWith('@')
    const next = () => {
      const c = shown[i++]
      if (!c) {
        setLeft(0)
        return
      }
      // A garment being moved doesn't get in its own way.
      const all = boards[c.id],
        b = all && {
          ...all,
          orders: all.orders.filter(o => o.id !== wanted?.id),
          pieces: all.pieces.filter(p => p.order !== wanted?.id),
        },
        order: Order = wanted
          ? { ...wanted, id: `match-${i}` }
          : { id: `match-${i}`, garment: g, size: custom ? '' : size, who: custom ? size.slice(1) : '', m },
        r = tryOrder(order, oneWayOf(c, b?.oneWay), b?.orders ?? [], b ? shapes(b.pieces, b.orders) : [], 90)
      got[c.id] = r && { ...r, order }
      setResults({ ...got })
      setLeft(shown.length - i)
      timer = window.setTimeout(next)
    }
    setResults({})
    setLeft(shown.length)
    setPick(null)
    timer = window.setTimeout(next, 40)
    return () => clearTimeout(timer)
  }, [mode, g, size, ids])
  const rank = (id: string) => {
    const r = results[id]
    return !r ? -1 : r.missing.length ? 1 - r.missing.length / 50 : 10 + r.snug
  }
  const ordered =
    mode === 'match'
      ? [...shown].sort((a, b) => rank(b.id) - rank(a.id))
      : [...shown].sort((a, b) =>
          sort === 'big'
            ? b.area - a.area
            : sort === 'small'
              ? a.area - b.area
              : sort === 'name'
                ? a.name.localeCompare(b.name)
                : (infoOf(b.id).added ?? 0) - (infoOf(a.id).added ?? 0),
        )
  const whole = Object.values(results).filter(r => r && !r.missing.length).length,
    top = mode === 'match' && !left && whole ? ordered[0]?.id : ''

  // Scraps swing gently as they're hung up.
  useEffect(() => {
    if (!line.current) return
    const t = gsap.from(line.current.querySelectorAll('.swing'), {
      rotation: 5,
      transformOrigin: '50% 0%',
      duration: 1.6,
      ease: 'elastic.out(1, .35)',
      stagger: 0.06,
    })
    return () => {
      t.progress(1).kill()
    }
  }, [mode, ids])
  const chosen = lib.cloths.find(c => c.id === pick),
    info = chosen ? infoOf(chosen.id) : {},
    own = chosen && !(chosen.id in SAMPLES),
    res = pick ? results[pick] : null
  /** Lays the order out on the chosen cloth. */
  const take = () => {
    if (!res || !chosen) return
    const o = { ...res.order, id: wanted?.id ?? newId() }
    onUse(
      chosen.id,
      o,
      res.pieces.map(p => ({ ...p, id: p.id.replace(res.order.id, o.id), order: o.id })),
    )
  }
  // In the guided flow the best cloth is chosen for them, so one tap goes on.
  useEffect(() => {
    if (wanted && top) setPick(p => p ?? top)
  }, [top])
  const edit = (v: Info & { name?: string }) => {
    if (chosen)
      lib.editScrap(chosen.id, v).then(ok => {
        if (!ok) setNote('This browser is out of space, so the change lasts only until you close the page.')
      })
  }
  const backup = async () =>
    setNote(
      await saveFile(
        `Offcut stash backup ${new Date().toLocaleDateString('en-CA')}`,
        'json',
        new Blob([JSON.stringify({ app: 'offcut', version: 1, library: lib.all, customers: book })], {
          type: 'application/json',
        }),
      ),
    )
  const restore = async (f: File) => {
    try {
      const d = JSON.parse(await f.text()) as { app?: string; library?: Library; customers?: unknown }
      if (d.app !== 'offcut') throw new Error()
      const r = lib.merge(tidy(d.library)),
        people: Book = Object.create(null)
      let n = 0
      if (d.customers && typeof d.customers === 'object')
        for (const [name, v] of Object.entries(d.customers).slice(0, 2000))
          if (!book[name] && v && typeof v === 'object') {
            const sizes = Object.entries(v as Record<string, unknown>).filter(([k, q]) => {
              const gt = allGarments().find(z => z.id === k)
              return gt && q && typeof q === 'object' && gt.fields.every(z => Number.isFinite((q as Measures)[z[0]]))
            })
            if (sizes.length) {
              people[name.slice(0, 30)] = Object.fromEntries(sizes) as Record<string, Measures>
              n++
            }
          }
      if (n) writeBook({ ...book, ...people })
      setNote(
        `Added ${r.scraps} ${r.scraps === 1 ? 'scrap' : 'scraps'}, ${r.patterns} ${r.patterns === 1 ? 'pattern' : 'patterns'} and ${n} ${n === 1 ? 'customer' : 'customers'}. Nothing you already had was changed.${(await r.kept) ? '' : ' This browser is out of space, so they last only until you close the page.'}`,
      )
    } catch {
      setNote("That file isn't an Offcut backup.")
    }
  }
  const total = lib.cloths.reduce((t, c) => t + c.area, 0),
    rescued = lib.cuts.filter(c => c.scrap).reduce((t, c) => t + c.area, 0)

  const filters = (
    <>
      <label className="lab" htmlFor="find">
        Search
      </label>
      <input
        id="find"
        type="search"
        value={find}
        placeholder="blue cotton, shelf 2"
        onChange={e => setFind(e.target.value)}
      />
      <div className="swatches" role="group" aria-label="Colour">
        {Object.keys(COLOURS)
          .filter(c => lib.cloths.some(q => infoOf(q.id).colour === c))
          .map(c => (
            <button
              key={c}
              aria-label={c}
              title={c}
              aria-pressed={colour === c}
              style={{ background: COLOURS[c] }}
              onClick={() => setColour(colour === c ? '' : c)}
            />
          ))}
      </div>
      <div className="pair">
        <select aria-label="Type of cloth" value={kind} onChange={e => setKind(e.target.value)}>
          <option value="">Any cloth</option>
          {KINDS.map(k => (
            <option key={k}>{k}</option>
          ))}
        </select>
        {mode === 'browse' && (
          <select aria-label="Order" value={sort} onChange={e => setSort(e.target.value)}>
            <option value="new">Newest first</option>
            <option value="big">Biggest first</option>
            <option value="small">Smallest first</option>
            <option value="name">By name</option>
          </select>
        )}
      </div>
    </>
  )
  return (
    <div className={`scan stash ${wanted ? 'inflow' : ''}`}>
      <svg className="defs" aria-hidden="true">
        <Fabrics cloths={lib.cloths} />
      </svg>
      {flowHead ?? (
        <header>
          <h1 className="logo">Offcut</h1>
          <div className="two-tabs" role="group" aria-label="Stash">
            <button
              aria-pressed={mode === 'browse'}
              onClick={() => {
                setMode('browse')
                setNote('')
              }}
            >
              All scraps
            </button>
            <button
              aria-pressed={mode === 'match'}
              onClick={() => {
                setMode('match')
                setNote('')
              }}
            >
              Match an order
            </button>
          </div>
          <button className="quit" onClick={onClose}>
            Back to the table
          </button>
        </header>
      )}
      <aside className="guide">
        <h2 ref={head} tabIndex={-1}>
          {wanted ? t('match.title') : mode === 'match' ? 'Which scrap will do?' : 'Your stash'}
        </h2>
        {wanted ? (
          <>
            <p>
              <b>
                {fullName(g)}, {orderSize(wanted)}
              </b>
            </p>
            <p>{t('match.hint')}</p>
            {!left && !whole && (
              <button className="alt" onClick={onNew}>
                {t('way.new')}
              </button>
            )}
          </>
        ) : mode === 'match' ? (
          <>
            <p>
              Choose what you need to make. Every scrap is tried, and the snuggest fit comes first so big scraps are
              saved for big jobs.
            </p>
            <label className="lab" htmlFor="mg">
              Garment
            </label>
            <select
              id="mg"
              value={g}
              onChange={e => {
                setG(e.target.value)
                setSize(garment(e.target.value).start)
              }}
            >
              {['Women', 'Men', 'Kids', 'Bags', 'Mine'].map(k => {
                const l = allGarments().filter(x => x.group === k)
                return (
                  l.length > 0 && (
                    <optgroup key={k} label={k}>
                      {l.map(x => (
                        <option key={x.id} value={x.id}>
                          {x.name}
                        </option>
                      ))}
                    </optgroup>
                  )
                )
              })}
            </select>
            <label className="lab" htmlFor="ms">
              Size
            </label>
            <select id="ms" value={size} onChange={e => setSize(e.target.value)}>
              {Object.keys(gm.sizes).map(s => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
              {who.length > 0 && (
                <optgroup label="Customers">
                  {who.map(n => (
                    <option key={n} value={`@${n}`}>
                      {n}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </>
        ) : (
          <p>
            <b className="dims">
              {lib.cloths.length} {lib.cloths.length === 1 ? 'scrap' : 'scraps'}
            </b>
            <br />
            {metre(total)} square metres of cloth
            {rescued > 0 && (
              <>
                <br />
                <b>{metre(rescued)} m² already cut from scraps</b>
              </>
            )}
          </p>
        )}
        <details className="filters" open={!wanted && wide}>
          <summary>{t('match.filter')}</summary>
          {filters}
        </details>
        {chosen && (
          <section className="card" ref={card}>
            <h3>{chosen.name}</h3>
            {(() => {
              const b = bounds(chosen.edge ?? chosen.poly)
              return (
                <p>
                  {Math.round(b.x1 - b.x0)} × {Math.round(b.y1 - b.y0)} cm, {metre(chosen.area)} m² usable
                </p>
              )
            })()}
            {mode === 'match' && res !== undefined ? (
              <>
                <p>
                  <b>
                    {!res
                      ? 'Too small for this.'
                      : res.missing.length
                        ? `No room for ${res.missing.length} of ${res.pieces.length} pieces.`
                        : `All ${res.pieces.length} pieces fit.`}
                  </b>
                </p>
                {res && !left && !wanted && (
                  <button className="go" onClick={take}>
                    {res.missing.length ? 'Lay out what fits' : 'Use this scrap'}
                  </button>
                )}
              </>
            ) : (
              <>
                {own ? (
                  <div key={chosen.id} className="edit">
                    <label>
                      Name
                      <input
                        defaultValue={chosen.name}
                        maxLength={40}
                        onBlur={e => {
                          const v = e.target.value.trim()
                          if (v && v !== chosen.name) edit({ name: v })
                        }}
                      />
                    </label>
                    <label>
                      Where it's kept
                      <input
                        defaultValue={info.place ?? ''}
                        maxLength={40}
                        placeholder="Shelf 2, blue box"
                        onBlur={e => {
                          if (e.target.value !== (info.place ?? '')) edit({ place: e.target.value.trim() })
                        }}
                      />
                    </label>
                    <div className="pair">
                      <label>
                        Cloth
                        <select value={info.kind ?? ''} onChange={e => edit({ kind: e.target.value || undefined })}>
                          <option value="">Not set</option>
                          {KINDS.map(k => (
                            <option key={k}>{k}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Colour
                        <select value={info.colour ?? ''} onChange={e => edit({ colour: e.target.value || undefined })}>
                          <option value="">Not set</option>
                          {Object.keys(COLOURS).map(k => (
                            <option key={k}>{k}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>
                ) : (
                  <p>
                    A sample scrap. {info.kind}, {info.colour}.
                  </p>
                )}
                <button className="go" onClick={() => onOpen(chosen.id)}>
                  Open on the table
                </button>
                {sure ? (
                  <div className="sure">
                    <span>{own ? 'Delete it for good?' : 'Remove this sample?'}</span>
                    <button
                      onClick={() => {
                        setNote(`${chosen.name} ${own ? 'deleted' : 'removed'}.`)
                        setPick(null)
                        setSure(false)
                        onRemove(chosen.id)
                      }}
                    >
                      {own ? 'Delete' : 'Remove'}
                    </button>
                    <button onClick={() => setSure(false)}>Keep</button>
                  </div>
                ) : (
                  <button className="clear" onClick={() => setSure(true)}>
                    {own ? 'Delete this scrap' : 'Remove this sample'}
                  </button>
                )}
              </>
            )}
          </section>
        )}
        {mode === 'browse' && !chosen && (
          <>
            <button className="alt" onClick={onScan}>
              Scan a scrap
            </button>
            <details className="backup" open={wide}>
              <summary>Keep it safe</summary>
              <p className="fine">
                Your stash lives only in this browser. Save a backup now and then, or to move to another device.
              </p>
              <div className="turns">
                <button onClick={backup}>Save backup</button>
                <label className="filebtn">
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={e => {
                      const f = e.target.files?.[0]
                      e.target.value = ''
                      if (f) restore(f)
                    }}
                  />
                  Restore
                </label>
              </div>
              {lib.hidden.length > 0 && (
                <button className="clear" onClick={() => lib.showSamples()}>
                  Bring back the samples
                </button>
              )}
            </details>
          </>
        )}
      </aside>
      <main>
        <p className="say" role="status">
          {mode === 'match'
            ? left
              ? `Trying ${gm.name} on ${left} more ${left === 1 ? 'scrap' : 'scraps'}`
              : whole
                ? `${whole} of ${shown.length} ${shown.length === 1 ? 'scrap' : 'scraps'} can make the whole ${gm.name}.`
                : wanted
                  ? t('match.none')
                  : shown.length
                    ? `No single scrap can make this ${gm.name}. Try a smaller size, or use new cloth.`
                    : 'No scraps match your search.'
            : note ||
              (shown.length
                ? ''
                : lib.cloths.length
                  ? 'No scraps match your search.'
                  : 'Your clothesline is empty. Scan your first scrap.')}
        </p>
        <ul className="hang" ref={line}>
          {ordered.map(c => {
            const e = c.edge ?? c.poly,
              b = bounds(e),
              w = b.x1 - b.x0,
              h = b.y1 - b.y0,
              r = results[c.id],
              i = infoOf(c.id),
              board = boards[c.id],
              onIt = board ? shapes(board.pieces, board.orders) : []
            // Pegs reach from the rope down to wherever the cloth's top edge is.
            const pegs = [0.22, 0.78].map(f => {
              const x = b.x0 + w * f
              let y = b.y1
              e.forEach(([x1, y1], n) => {
                const [x2, y2] = e[(n + 1) % e.length]
                if (x1 > x !== x2 > x) y = Math.min(y, y1 + ((x - x1) / (x2 - x1)) * (y2 - y1))
              })
              return [x, y] as Pt
            })
            const tag =
              mode === 'match'
                ? r === undefined
                  ? ''
                  : !r
                    ? 'Too small'
                    : r.missing.length
                      ? `Short by ${r.missing.length}`
                      : c.id === top
                        ? 'Best match'
                        : 'Fits'
                : fresh.includes(c.id)
                  ? 'New'
                  : ''
            return (
              <li key={c.id}>
                <button
                  aria-pressed={pick === c.id}
                  className={mode === 'match' && r === null ? 'no' : ''}
                  onClick={() => {
                    setPick(pick === c.id ? null : c.id)
                    if (pick !== c.id) showCard()
                    setSure(false)
                  }}
                >
                  <svg
                    className="swing"
                    style={{ width: `calc(var(--k) * ${w + 6})` }}
                    viewBox={`${b.x0 - 3} ${b.y0 - 7} ${w + 6} ${h + 11}`}
                    aria-hidden="true"
                  >
                    <path d={clothPath(c)} fillRule="evenodd" fill="#062d25" transform="translate(1.2 1.6)" />
                    <path d={clothPath(c)} fillRule="evenodd" fill={`url(#${c.fabric})`} />
                    {c.flaws.map((f, n) => (
                      <circle
                        key={n}
                        cx={f.at[0]}
                        cy={f.at[1]}
                        r={f.r}
                        fill="none"
                        stroke="#ffd02e"
                        strokeWidth=".6"
                        strokeDasharray="1.2 .8"
                      />
                    ))}
                    {onIt.map(s => (
                      <path key={s.piece.id} d={toPath(s.o)} fill="#d8cfd3" stroke="#17231f" strokeWidth=".5" />
                    ))}
                    {mode === 'match' &&
                      r &&
                      r.pieces
                        .filter(p => p.on)
                        .map(p => (
                          <path
                            key={p.id}
                            d={toPath(outline(p, [r.order]))}
                            fill="#fff0e6"
                            stroke="#17231f"
                            strokeWidth=".6"
                            strokeDasharray="1.8 1"
                          />
                        ))}
                    {pegs.map(([x, y], n) => (
                      <g key={n}>
                        <path d={`M${x} ${b.y0 - 7}V${y + 2}`} stroke="#fff6f2" strokeWidth=".5" />
                        <rect
                          x={x - 1.1}
                          y={y - 3}
                          width="2.2"
                          height="6"
                          rx=".6"
                          fill="#b98d62"
                          stroke="#17231f"
                          strokeWidth=".3"
                        />
                      </g>
                    ))}
                  </svg>
                  <b>{c.name}</b>
                  <small>
                    {[`${Math.round(w)} × ${Math.round(h)} cm`, i.kind, c.id in SAMPLES ? t('sample') : i.place]
                      .filter(Boolean)
                      .join(', ')}
                  </small>
                  {tag && <em className={tag === 'Best match' ? 'top' : ''}>{tag}</em>}
                </button>
              </li>
            )
          })}
        </ul>
      </main>
      {wanted && (
        <Bar onBack={onClose}>
          {!left && !whole ? (
            <>
              <button className="alt" onClick={onScan}>
                {t('cloth.scan')}
              </button>
              {res ? (
                <button className="go" onClick={take}>
                  {t('match.partly')}
                </button>
              ) : (
                <button className="go" onClick={onNew}>
                  {t('way.new')}
                </button>
              )}
            </>
          ) : (
            <button className="go" disabled={!res || !!left} onClick={take}>
              {!chosen || left
                ? t(left ? 'match.checking' : 'match.tap')
                : t(!res ? 'fit.big' : res.missing.length ? 'match.partly' : 'match.use', { name: chosen.name })}
            </button>
          )}
        </Bar>
      )}
    </div>
  )
}
