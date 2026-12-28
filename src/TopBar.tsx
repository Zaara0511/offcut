import { Logo, Speaker } from './art'
import { t } from './i18n'
import { Menu } from './Menu'
import { setSound, useSound } from './sound'
import { LangSwitch, UnitSwitch } from './Listen'
import { replayTips } from './tips'

type Props = {
  /** Busy for the few seconds the scissors are moving. */
  busy: boolean
  onNew: () => void
  onStash: () => void
  onScan: () => void
  onPattern: () => void
  onAbout: () => void
  home: () => void
}
/** One row at every size. Only what is needed on every step; the rest is in the menu. */
export default function TopBar({ busy, onNew, onStash, onScan, onPattern, onAbout, home }: Props) {
  const sound = useSound()
  return (
    <header className="topbar">
      <h1>
        <button className="home" aria-label={t('top.home')} disabled={busy} onClick={home}>
          <Logo />
        </button>
      </h1>
      <div className="cloths">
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
        <button disabled={busy} onClick={replayTips}>
          {t('tour.show')}
        </button>
        <button disabled={busy} onClick={onScan}>
          {t('cloth.scan')}
        </button>
        <button disabled={busy} onClick={onNew}>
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
