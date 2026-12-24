import { Logo, Speaker } from './art'
import { Cloth } from './data'
import { bounds } from './geometry'
import { setSound, useSound } from './sound'
import { clothPath } from './Stash'

type Props = {
  cloths: Cloth[]
  current: string
  /** Busy while the engine searches or the scissors cut, when changing cloth would pull it out from under them. */
  busy: boolean
  planning: boolean
  onPick: (id: string, name: string) => void
  onStash: () => void
  onScan: () => void
  home: () => void
}
export default function TopBar({ cloths, current, busy, planning, onPick, onStash, onScan, home }: Props) {
  const sound = useSound()
  return (
    <header>
      <h1>
        <button className="home" aria-label="Offcut, about this app" onClick={home}>
          <Logo />
        </button>
      </h1>
      <div className="cloths" role="group" aria-label="Choose the cloth">
        <button className="scanbtn plainbtn" disabled={!planning} onClick={() => onStash()}>
          Stash, {cloths.length}
        </button>
        <div className="thumbs">
          {cloths
            .filter((s, i, a) => i >= a.length - 4 || s.id === current)
            .map(s => {
              const b = bounds(s.edge ?? s.poly)
              return (
                <button
                  key={s.id}
                  aria-pressed={s.id === current}
                  aria-label={s.name}
                  title={s.name}
                  disabled={busy}
                  onClick={() => onPick(s.id, s.name)}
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
        <button className="scanbtn" disabled={!planning} onClick={() => onScan()}>
          Scan a scrap
        </button>
        <button
          className="newcloth"
          aria-pressed={current === 'roll'}
          disabled={busy}
          onClick={() => onPick('roll', '')}
        >
          New cloth
        </button>
        <button
          className="soundbtn"
          aria-pressed={sound}
          aria-label="Sound"
          title={sound ? 'Sound is on' : 'Sound is off'}
          onClick={() => setSound(!sound)}
        >
          <Speaker on={sound} />
        </button>
      </div>
    </header>
  )
}
