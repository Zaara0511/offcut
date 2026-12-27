import { Board, Cloth, partsOf } from './data'
import { t, tn } from './i18n'
import { Sheet } from './Sheet'
import { Stage } from './Ticket'
import { clothName, fullName, sizeOfOrder } from './words'

type Props = {
  board: Board
  cloth: Cloth
  stage: Stage
  /** Garments whose every piece is ready. */
  whole: Set<string>
  /** Unfinished garments to cut anyway, and how many of their pieces are ready. */
  also: string[]
  ready: (order: string) => number
  onAlso: (order: string, on: boolean) => void
  /** What the cut will use. */
  used: number
  metres: number
  count: number
  mine: boolean
  onPrint: () => void
  onUncut: () => void
}
/** The Cut step: says exactly what will be cut before anything happens. */
export function CutSummary({
  board,
  cloth,
  stage,
  whole,
  also,
  ready,
  onAlso,
  used,
  metres,
  count,
  mine,
  onPrint,
  onUncut,
}: Props) {
  const going = board.orders.filter(o => whole.has(o.id) || also.includes(o.id)),
    out = board.orders.filter(o => !whole.has(o.id)),
    done = stage === 'cut'
  return (
    <Sheet label={t('cut.title')} open={stage !== 'cutting'} line={<b>{t(done ? 'cut.done' : 'cut.check')}</b>}>
      <h2 className="again">{t(done ? 'cut.done' : 'cut.check')}</h2>
      {going.length > 0 ? (
        <>
          <ul>
            {going.map(o => {
              const n = partsOf(o).reduce((s, p) => s + p.qty, 0)
              return (
                <li key={o.id}>
                  <b>{fullName(o.garment)}</b>
                  <p>
                    {sizeOfOrder(o)},{' '}
                    {whole.has(o.id) ? tn('cut.pieces', n) : t('cut.some', { n: ready(o.id), all: n })}
                  </p>
                </li>
              )
            })}
          </ul>
          <p>
            {cloth.roll
              ? t('cut.metres', { m: metres.toFixed(2), n: count })
              : t('cut.used', { p: used, cloth: clothName(cloth), n: count })}
          </p>
        </>
      ) : (
        <p className="warn">{t('cut.nothing')}</p>
      )}
      {out.length > 0 && !done && (
        <section className="leftout">
          <h3>{t('cut.leftout')}</h3>
          {out.map(o => (
            <div key={o.id}>
              <p>{t('cut.why', { name: fullName(o.garment) })}</p>
              {ready(o.id) > 0 && (
                <label className="facing">
                  <input
                    type="checkbox"
                    checked={also.includes(o.id)}
                    disabled={stage !== 'plan'}
                    onChange={e => onAlso(o.id, e.target.checked)}
                  />
                  {tn('cut.anyway', ready(o.id))}
                </label>
              )}
            </div>
          ))}
        </section>
      )}
      <p className="explain">{t(done ? (mine ? 'cut.after.mine' : 'cut.after') : 'cut.explain')}</p>
      <button className="alt" disabled={stage === 'cutting'} onClick={onPrint}>
        {t('cut.print')}
      </button>
      {done && (
        <button className="alt" onClick={onUncut}>
          {t('cut.back')}
        </button>
      )}
      <p className="draftnote">{t('draft')}</p>
    </Sheet>
  )
}
