import { useEffect, useRef } from 'react'
import { t } from './i18n'

type Props = { onSave: () => void; onDont: () => void; onCancel: () => void }
/** Asks before leaving a cloth that was cut but whose leftovers aren't saved. */
export function AskSave({ onSave, onDont, onCancel }: Props) {
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = box.current!,
      from = document.activeElement
    d.showModal()
    return () => {
      d.close()
      if (from instanceof HTMLElement && from.isConnected) from.focus()
    }
  }, [])
  return (
    <dialog
      ref={box}
      className="ask"
      aria-labelledby="asktitle"
      onCancel={e => {
        e.preventDefault()
        onCancel()
      }}
    >
      <h2 id="asktitle">{t('ask.title')}</h2>
      <p>{t('ask.body')}</p>
      <button className="go" onClick={onSave}>
        {t('ask.save')}
      </button>
      <button className="alt" onClick={onDont}>
        {t('ask.dont')}
      </button>
      <button className="alt" onClick={onCancel}>
        {t('ask.cancel')}
      </button>
    </dialog>
  )
}
