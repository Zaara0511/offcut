import { Fabrics } from './art'
import { Cloth, WIDTHS } from './data'
import { bounds } from './geometry'
import { t } from './i18n'
import { SAMPLES } from './library'
import { clothPath } from './Stash'
import { rollWidth } from './units'
import { clothName, clothSize } from './words'

const Card = ({ c, on, onPick }: { c: Cloth; on: boolean; onPick: () => void }) => {
  const b = bounds(c.edge ?? c.poly)
  return (
    <li>
      <button aria-pressed={on} onClick={onPick}>
        <svg viewBox={`${b.x0 - 2} ${b.y0 - 2} ${b.x1 - b.x0 + 5} ${b.y1 - b.y0 + 5}`} aria-hidden="true">
          <path d={clothPath(c)} fillRule="evenodd" fill="#062d25" transform="translate(1.4 1.8)" />
          <path d={clothPath(c)} fillRule="evenodd" fill={`url(#${c.fabric})`} />
        </svg>
        <b>{clothName(c)}</b>
        <span>{clothSize(c)}</span>
        {c.id in SAMPLES && <em>{t('sample')}</em>}
      </button>
    </li>
  )
}
/** "I have leftover cloth": scan it, or choose one that is already saved. */
export function ClothStep({
  cloths,
  current,
  onPick,
}: {
  cloths: Cloth[]
  current: string
  onPick: (c: Cloth) => void
}) {
  const mine = cloths.filter(c => !(c.id in SAMPLES)).reverse(),
    samples = cloths.filter(c => c.id in SAMPLES)
  return (
    <section className="page">
      <svg className="defs" aria-hidden="true">
        <Fabrics cloths={cloths} />
      </svg>
      <h2>{t('cloth.title')}</h2>
      <p>{t('cloth.hint')}</p>
      {mine.length > 0 && (
        <>
          <h3>{t('cloth.mine')}</h3>
          <ul className="picks">
            {mine.map(c => (
              <Card key={c.id} c={c} on={c.id === current} onPick={() => onPick(c)} />
            ))}
          </ul>
        </>
      )}
      {samples.length > 0 && (
        <>
          <h3>{t('cloth.samples')}</h3>
          <ul className="picks">
            {samples.map(c => (
              <Card key={c.id} c={c} on={c.id === current} onPick={() => onPick(c)} />
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
/** "I'm buying new cloth": how wide is the roll? */
export const WidthStep = ({ width, onWidth }: { width: number; onWidth: (inches: number) => void }) => (
  <section className="page">
    <h2>{t('width.title')}</h2>
    <p>{t('width.hint', { w: rollWidth(44) })}</p>
    <div className="rolls" role="group" aria-label={t('width.title')}>
      {WIDTHS.map(w => (
        <button key={w} aria-pressed={w === width} onClick={() => onWidth(w)}>
          <svg viewBox="0 0 120 70" aria-hidden="true">
            <Fabrics cloths={[]} />
            <g transform="scale(2)">
              <rect x="2" y={32 - w / 2} width="46" height={w / 2} fill="url(#dot)" />
              <rect x="48" y={30.5 - w / 2} width="8" height={w / 2 + 3} rx="1.5" fill="#8a6442" />
            </g>
          </svg>
          <b>{rollWidth(w)}</b>
        </button>
      ))}
    </div>
  </section>
)
