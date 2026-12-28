import { Fabrics, LeftoverArt, Logo, OrderArt, RollArt } from './art'
import { Flow } from './flow'
import { t } from './i18n'
import { LangSwitch, Listen } from './Listen'
import { replayTips } from './tips'

type Props = {
  /** What was being made last time, for people coming back. */
  last: { what: string; go: () => void } | null
  pieces: number
  onStart: (f: Flow) => void
  onPieces: () => void
  onAbout: () => void
}
/** The first screen: three ways in, in the tailor's own words. */
export default function Home({ last, pieces, onStart, onPieces, onAbout }: Props) {
  const ways: [Flow, () => React.JSX.Element][] = [
    ['scrap', LeftoverArt],
    ['order', OrderArt],
    ['new', RollArt],
  ]
  return (
    <div className="start">
      <svg className="defs" aria-hidden="true">
        <Fabrics cloths={[]} />
      </svg>
      <header>
        <h1>
          <Logo />
        </h1>
        <LangSwitch />
      </header>
      <main>
        <div className="headline">
          <h2>{t('home.title')}</h2>
          <Listen text={t('listen.home')} />
        </div>
        {last && (
          <button className="cta last-work" onClick={last.go}>
            <b>{t('home.continue')}</b>
            <span>{last.what}</span>
          </button>
        )}
        <div className="ways">
          {ways.map(([f, Art]) => (
            <button key={f} onClick={() => onStart(f)}>
              <Art />
              <span>
                <b>{t(`home.${f}`)}</b>
                <small>{t(`home.${f}.how`)}</small>
              </span>
            </button>
          ))}
        </div>
        <div className="more-ways">
          <button onClick={onPieces}>{t('home.pieces', { n: pieces })}</button>
          <button onClick={replayTips}>{t('tour.show')}</button>
          <button onClick={onAbout}>{t('home.about')}</button>
        </div>
      </main>
    </div>
  )
}
