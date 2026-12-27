import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import {
  BigScissors,
  Buttons,
  Chalk,
  Fabrics,
  GarmentIcon,
  Logo,
  Pin,
  PinCushion,
  Speaker,
  Spool,
  TapeRoll,
} from './art'
import { ABOUT } from './about'
import { Order, SCRAPS, partOf, piecesFor } from './data'
import { GARMENTS, garment, sizeOf } from './garments'
import { innerPoint, place, toPath } from './geometry'
import { arrange, shapes } from './layout'
import race from './race.json'
import scrapPhoto from './samples/scrap.jpg'
import { t } from './i18n'
import { LangSwitch } from './Listen'
import { useSettings } from './settings'
import { play, setSound, useSound } from './sound'
import { rollWidth } from './units'
import { partName, sizeWord } from './words'

const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const IDEAS = [
  ['jhabla', '3-6 mo'],
  ['tote', 'Mini'],
  ['pouch', 'L'],
] as const
const cloth = SCRAPS[0],
  edge = toPath(cloth.poly)
/** The edge of the marigold scrap in the sample photo, in photo pixels. */
const TRACED = 'M444 232L712 156L900 206L1172 126L1246 420L1150 562L1258 868L904 940L676 828L458 928L382 584L460 360Z'

export default function Landing({ go }: { go: (to: 'home' | 'scan') => void }) {
  const [pick, setPick] = useState(0),
    [auto, setAuto] = useState(!still),
    sound = useSound()
  useSettings()
  const layouts = useMemo(
    () =>
      IDEAS.map(([g, size]) => {
        const o: Order = { id: g, garment: g, size, who: '', m: sizeOf(garment(g), size) }
        return { o, s: shapes(arrange(piecesFor(o), [o], cloth), [o]) }
      }),
    [],
  )
  const pieces = useRef<SVGGElement>(null),
    chalk = useRef<SVGPathElement>(null),
    tape = useRef<HTMLDivElement>(null),
    page = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!auto) return
    const timer = setInterval(() => {
      if (!document.hidden) setPick(p => (p + 1) % IDEAS.length)
    }, 3800)
    return () => clearInterval(timer)
  }, [auto])
  // Pattern pieces flutter down onto the cloth, then the pins drop.
  useLayoutEffect(() => {
    if (still || !pieces.current) return
    const tl = gsap
      .timeline()
      .from(pieces.current.querySelectorAll('.fall'), {
        y: -34,
        x: () => gsap.utils.random(-14, 14),
        rotation: () => gsap.utils.random(-22, 22),
        opacity: 0,
        duration: 0.55,
        ease: 'back.out(1.3)',
        stagger: 0.07,
        transformOrigin: '50% 50%',
      })
      .from(
        pieces.current.querySelectorAll('.drop'),
        { y: -10, opacity: 0, duration: 0.25, ease: 'power3.in', stagger: 0.06 },
        '-=.15',
      )
    return () => {
      tl.progress(1).kill()
    }
  }, [pick])
  useLayoutEffect(() => {
    if (still) return
    const c = gsap.context(() => {
      gsap.fromTo(chalk.current, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.8, ease: 'power1.inOut' })
      gsap.from('.prop', { y: -26, opacity: 0, duration: 0.7, ease: 'back.out(1.6)', stagger: 0.08, delay: 0.15 })
    }, page)
    return () => c.revert()
  }, [])
  // A tape measure along the top pulls out as you read down the page.
  useEffect(() => {
    const f = () => {
      const d = document.documentElement,
        m = d.scrollHeight - d.clientHeight
      if (tape.current) tape.current.style.transform = `scaleX(${m > 0 ? Math.min(1, d.scrollTop / m) : 0})`
    }
    f()
    addEventListener('scroll', f, { passive: true })
    addEventListener('resize', f)
    return () => {
      removeEventListener('scroll', f)
      removeEventListener('resize', f)
    }
  }, [])
  const choose = (i: number) => {
    setAuto(false)
    setPick(i)
    play('pin')
  }
  const { o, s } = layouts[pick],
    what = t(`land.${IDEAS[pick][0]}`)
  const Start = () => (
    <>
      <button className="cta" onClick={() => go('home')}>
        {t('land.start')}
      </button>
      <button className="cta two" onClick={() => go('scan')}>
        {t('land.scan')}
      </button>
    </>
  )

  return (
    <div className="land" ref={page}>
      <div className="pull" aria-hidden="true">
        <div ref={tape} />
      </div>
      <header className="top">
        <button className="skip" onClick={() => go('home')}>
          {t('land.skip')}
        </button>
        <Logo />
        <LangSwitch />
        <button
          className="soundbtn"
          aria-pressed={sound}
          aria-label={t('land.sound')}
          title={t(sound ? 'top.sound.on' : 'top.sound.off')}
          onClick={() => setSound(!sound)}
        >
          <Speaker on={sound} />
        </button>
        <button className="cta small" onClick={() => go('home')}>
          {t('land.start')}
        </button>
      </header>
      <main>
        <section className="hero2">
          <div className="words">
            <h1>
              {t('land.can')} <span key={pick}>{what}</span>
            </h1>
            <p>{t('land.lead')}</p>
            <div className="ctas">
              <Start />
            </div>
          </div>
          <div className="scene">
            <svg className="big" viewBox="2 2 92 76" role="img" aria-label={t('land.alt.hero', { what })}>
              <Fabrics cloths={[]} />
              <path d={edge} fill="#062d25" transform="translate(1.6 2.2)" />
              <path d={edge} fill="url(#print)" />
              <mask id="heroline" maskUnits="userSpaceOnUse" x="0" y="0" width="110" height="90">
                <path
                  ref={chalk}
                  d={edge}
                  pathLength={1}
                  fill="none"
                  stroke="#fff"
                  strokeWidth="5"
                  strokeDasharray="1 1"
                />
              </mask>
              <path
                d={edge}
                mask="url(#heroline)"
                fill="none"
                stroke="#ffc9d6"
                strokeWidth=".9"
                strokeDasharray="2.4 .9"
                strokeLinecap="round"
              />
              <ellipse cx={cloth.flaws[0].at[0]} cy={cloth.flaws[0].at[1]} rx="1.8" ry="2.2" fill="#6b3b2a" />
              <g ref={pieces} key={pick}>
                {s.map(q => {
                  const p = partOf(q.piece, [o]),
                    m = innerPoint(q.o),
                    name = partName(o, p.name),
                    size = Math.min(
                      2.6,
                      ((Math.max(...q.o.map(v => v[0])) - Math.min(...q.o.map(v => v[0]))) / name.length) * 1.4,
                    )
                  return (
                    <g key={q.piece.id}>
                      <g className="fall">
                        <path d={toPath(q.o)} fill="#0b1440" opacity=".4" transform="translate(.6 .9)" />
                        <path
                          d={toPath(q.o)}
                          fill="#fff0e6"
                          stroke="#17231f"
                          strokeWidth=".35"
                          strokeDasharray="1.2 .7"
                        />
                        <path d={toPath(place(p.stitch, q.piece))} fill="none" stroke="#c9a693" strokeWidth=".18" />
                        <text x={m[0]} y={m[1] + 1} fontSize={size} fontWeight="700" textAnchor="middle" fill="#17231f">
                          {name}
                        </text>
                      </g>
                      <g transform={`translate(${m[0] - 0.8} ${m[1] - (size > 2 ? 5 : 2.4)})`}>
                        <g className="drop">
                          <Pin />
                        </g>
                      </g>
                    </g>
                  )
                })}
              </g>
            </svg>
            <div className="choose" role="group" aria-label={t('land.else')}>
              {IDEAS.map(([g], i) => (
                <button key={g} aria-pressed={i === pick} onClick={() => choose(i)}>
                  <GarmentIcon id={g} />
                  {t(`land.${g}`)[0].toUpperCase() + t(`land.${g}`).slice(1)}
                </button>
              ))}
            </div>
          </div>
          <div className="prop p-tape">
            <TapeRoll />
          </div>
          <div className="prop p-cut">
            <BigScissors />
          </div>
          <div className="prop p-pins">
            <PinCushion />
          </div>
          <div className="prop p-sp1">
            <Spool colour="#e5386d" dark="#a81c4a" />
          </div>
          <div className="prop p-sp2">
            <Spool colour="#ffd02e" dark="#c99a12" />
          </div>
          <div className="prop p-but">
            <Buttons />
          </div>
          <div className="prop p-chalk">
            <Chalk />
          </div>
        </section>

        <section className="how2 pinkband">
          <h2>{t('land.how')}</h2>
          <ol>
            <li>
              <figure>
                <svg viewBox="0 0 1400 1050" role="img" aria-label={t('land.1.alt')}>
                  <image href={scrapPhoto} width="1400" height="1050" />
                  <path d={TRACED} fill="none" stroke="#17231f" strokeWidth="20" opacity=".5" />
                  <path
                    d={TRACED}
                    fill="none"
                    stroke="#ffc9d6"
                    strokeWidth="13"
                    strokeDasharray="42 18"
                    strokeLinecap="round"
                  />
                </svg>
              </figure>
              <h3>{t('land.1')}</h3>
              <p>{t('land.1.how')}</p>
            </li>
            <li>
              <figure className="grn">
                <svg viewBox="0 0 280 210" role="img" aria-label={t('land.2.alt')}>
                  {['tote', 'jhabla', 'pouch'].map((g, i) => (
                    <g key={g} transform={`translate(34 ${20 + i * 60})`}>
                      <rect width="212" height="52" fill="#ffd02e" />
                      <g transform="translate(6 2) scale(.8)">
                        <GarmentIcon id={g} />
                      </g>
                      <text x="66" y="24" fontSize="17" fontWeight="700" fill="#17231f">
                        {[t('g.tote'), t('land.2.baby'), t('g.pouch')][i]}
                      </text>
                      <text x="66" y="42" fontSize="14" fill="#17231f">
                        {
                          [
                            t('land.2.whole'),
                            t('land.2.upto', { size: sizeWord('6-12 mo') }),
                            t('land.2.upto', { size: t('pdf.size', { size: 'L' }) }),
                          ][i]
                        }
                      </text>
                    </g>
                  ))}
                </svg>
              </figure>
              <h3>{t('land.2')}</h3>
              <p>{t('land.2.how', { n: GARMENTS.length })}</p>
            </li>
            <li>
              <figure className="grn">
                <svg viewBox="0 0 280 210" role="img" aria-label={t('land.3.alt')}>
                  {[0, 1, 2, 3, 4, 5].map(i => (
                    <g key={i}>
                      <rect
                        x={41 + (i % 3) * 68}
                        y={18 + (i > 2 ? 90 : 0)}
                        width="62"
                        height="84"
                        fill="#062d25"
                        transform="translate(3 4)"
                      />
                      <rect x={41 + (i % 3) * 68} y={18 + (i > 2 ? 90 : 0)} width="62" height="84" fill="#fff" />
                    </g>
                  ))}
                  <path
                    d="M58 178V60Q98 58 104 32L132 32Q140 52 148 32L176 32Q182 58 222 60V178Z"
                    fill="none"
                    stroke="#17231f"
                    strokeWidth="4"
                  />
                  <path
                    d="M66 170V68Q104 66 112 40M214 170V68Q176 66 168 40M66 170H214"
                    fill="none"
                    stroke="#b98f7d"
                    strokeWidth="2"
                    strokeDasharray="6 4"
                  />
                </svg>
              </figure>
              <h3>{t('land.3')}</h3>
              <p>{t('land.3.how')}</p>
            </li>
            <li>
              <figure className="grn">
                <svg viewBox="0 0 280 210" role="img" aria-label={t('land.4.alt')}>
                  <path d="M0 40Q140 58 280 40" fill="none" stroke="#e8d9b8" strokeWidth="4" />
                  {SCRAPS.map((c, i) => (
                    <g key={c.id} transform={`translate(${8 + i * 92} ${50 + (i === 1 ? 6 : 0)})`}>
                      <path
                        d={toPath(c.poly)}
                        transform="scale(.9 1.35)"
                        fill={`url(#${c.fabric})`}
                        stroke="#17231f"
                        strokeWidth="1"
                      />
                      {[22, 62].map(x => (
                        <rect
                          key={x}
                          x={x}
                          y={-9}
                          width="6"
                          height="24"
                          rx="2"
                          fill="#b98d62"
                          stroke="#17231f"
                          strokeWidth="1"
                        />
                      ))}
                    </g>
                  ))}
                </svg>
              </figure>
              <h3>{t('land.4')}</h3>
              <p>{t('land.4.how')}</p>
            </li>
          </ol>
        </section>

        <section className="race">
          <div>
            <h2>{t('land.race')}</h2>
            <p>{t('land.race.how', { w: rollWidth(44) })}</p>
          </div>
          {[
            [t('land.race.rows'), race.rows, race.plain],
            [t('land.race.ours'), race.smart, race.layout],
          ].map(([name, n, l], i) => (
            <figure key={i} className={i ? 'ours' : ''}>
              <figcaption>
                <span>{name as string}</span>
                <b>
                  {((n as number) / 100).toFixed(2)} {t('unit.m')}
                </b>
              </figcaption>
              <svg
                viewBox={`-2 -2 ${race.rows + 6} ${race.width + 6}`}
                role="img"
                aria-label={`${name}, ${((n as number) / 100).toFixed(2)} ${t('unit.m')}`}
              >
                <rect x="2" y="3" width={n as number} height={race.width} fill="#062d25" />
                <rect width={n as number} height={race.width} fill="url(#dot)" />
                {(l as string[]).map((d, k) => (
                  <path key={k} d={d} fill={i ? '#fff0e6' : '#ffc9d6'} stroke="#17231f" strokeWidth=".9" />
                ))}
                {i > 0 && (
                  <g>
                    <rect
                      x={(n as number) + 3}
                      width={race.rows - (n as number) - 3}
                      height={race.width}
                      fill="none"
                      stroke="#ffd02e"
                      strokeWidth="1.6"
                      strokeDasharray="6 4"
                    />
                    <text
                      x={((n as number) + race.rows) / 2 + 1.5}
                      y={race.width / 2 - 2}
                      fontSize="17"
                      fontWeight="700"
                      textAnchor="middle"
                      fill="#ffd02e"
                    >
                      {((race.rows - (n as number)) / 100).toFixed(2)} {t('unit.m')}
                    </text>
                    <text
                      x={((n as number) + race.rows) / 2 + 1.5}
                      y={race.width / 2 + 15}
                      fontSize="14"
                      textAnchor="middle"
                      fill="#fff"
                    >
                      {t('land.race.saved')}
                    </text>
                  </g>
                )}
              </svg>
            </figure>
          ))}
          <p className="fineprint">{t('land.race.fine')}</p>
        </section>

        <section className="facts pinkband">
          <h2>{t('land.facts')}</h2>
          <ul>
            <li>
              <b>{t('land.f1')}</b>
              {t('land.f1.how')}
            </li>
            <li>
              <b>{t('land.f2')}</b>
              {t('land.f2.how')}
            </li>
            <li>
              <b>{t('land.f3')}</b>
              {t('land.f3.how')}
            </li>
          </ul>
          <p className="fineprint">{t('land.draft')}</p>
        </section>

        <section className="last">
          <h2>{t('land.last')}</h2>
          <div className="ctas">
            <Start />
          </div>
          <div className="lastcut">
            <BigScissors />
          </div>
        </section>
      </main>
      {(ABOUT.name || ABOUT.code) && (
        <footer className="foot">
          {ABOUT.name && <span>{t('land.by', { name: ABOUT.name })}</span>}
          {ABOUT.code && <a href={ABOUT.code}>{t('land.code')}</a>}
        </footer>
      )}
    </div>
  )
}
