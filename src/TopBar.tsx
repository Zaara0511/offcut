import { Logo, Speaker } from './art'
import { Cloth } from './data'
import { bounds } from './geometry'
import { t } from './i18n'
import { SAMPLES } from './library'
import { Menu } from './Menu'
import { setSound, useSound } from './sound'
import { clothPath } from './Stash'
import { clothName } from './words'
import { LangSwitch, UnitSwitch } from './Listen'

type Props = {
  cloths: Cloth[]
  current: string
  /** Busy for the few seconds the scissors are moving. */
  busy: boolean
  onPick: (id: string, name: string) => void
  onStash: () => void
  onScan: () => void
  onPattern: () => void
  onAbout: () => void
  home: () => void
}
/** One row at every size. On phones the cloth buttons move into the menu. */
export default function TopBar({ cloths, current, busy, onPick, onStash, onScan, onPattern, onAbout, home }: Props) {
  const sound = useSound()
  return (
    <header className="topbar">
      <h1>
        <button className="home" aria-label={t('top.home')} disabled={busy} onClick={home}>
          <Logo />
        </button>
      </h1>
      <div className="cloths" role="group" aria-label={t('top.cloths')}>
        <div className="thumbs wide">
          {cloths
            .filter((s, i, a) => i >= a.length - 4 || s.id === current)
            .map(s => {
              const b = bounds(s.edge ?? s.poly),
                name = s.id in SAMPLES ? `${clothName(s)}, ${t('sample')}` : clothName(s)
              return (
                <button
                  key={s.id}
                  aria-pressed={s.id === current}
                  aria-label={name}
                  title={name}
                  disabled={busy}
                  onClick={() => onPick(s.id, clothName(s))}
                >
                  <svg viewBox={`${b.x0 - 2} ${b.y0 - 2} ${b.x1 - b.x0 + 4} ${b.y1 - b.y0 + 4}`}>
                    <path
                      d={clothPath(s)}
                      fillRule="evenodd"
                      fill={`url(#${s.fabric})`}
                      stroke="#17231f"
                      strokeWidth="1.6"
                    />
                  </svg>
                </button>
              )
            })}
        </div>
        <button className="scanbtn wide" disabled={busy} onClick={onScan}>
          {t('cloth.scan')}
        </button>
        <button
          className="newcloth wide"
          aria-pressed={current === 'roll'}
          disabled={busy}
          onClick={() => onPick('roll', '')}
        >
          {t('cloth.new')}
        </button>
        <button className="scanbtn plainbtn" disabled={busy} onClick={onStash}>
          {t('top.pieces')}
        </button>
      </div>
      <div className="wide">
        <LangSwitch />
      </div>
      <Menu
        className="mainmenu"
        name={t('top.menu')}
        label={
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 6H21M3 12H21M3 18H21" />
          </svg>
        }
      >
        <button disabled={busy} onClick={home}>
          {t('top.home.short')}
        </button>
        <button disabled={busy} onClick={onScan}>
          {t('cloth.scan')}
        </button>
        <button disabled={busy} onClick={() => onPick('roll', '')}>
          {t('cloth.new')}
        </button>
        <button disabled={busy} onClick={onPattern}>
          {t('mine.scan')}
        </button>
        <button data-stay aria-pressed={sound} onClick={() => setSound(!sound)}>
          <Speaker on={sound} /> {t(sound ? 'top.sound.on' : 'top.sound.off')}
        </button>
        <button disabled={busy} onClick={onAbout}>
          {t('home.about')}
        </button>
        <div className="choices" data-stay>
          <LangSwitch />
          <UnitSwitch />
        </div>
      </Menu>
    </header>
  )
}
