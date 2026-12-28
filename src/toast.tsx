// Short messages that are always on screen, wherever the page is scrolled to.
import { useEffect, useSyncExternalStore } from 'react'
import { t } from './i18n'

type Note = { id: number; text: string; show: boolean }
let now: Note = { id: 0, text: '', show: false }
const heard = new Set<() => void>()
const set = (n: Note) => {
  now = n
  heard.forEach(f => f())
}
/** Reads a message to screen readers and, unless `quiet`, also shows it in a toast. */
export const announce = (text: string, quiet = false) => set({ id: now.id + 1, text, show: !!text && !quiet })
export const hideToast = () => now.show && set({ ...now, show: false })
const useNote = () =>
  useSyncExternalStore(
    f => {
      heard.add(f)
      return () => heard.delete(f)
    },
    () => now,
  )

/** Sits once at the top of the app. The spoken copy stays in the page so that it is announced on every screen. */
export function Toasts() {
  const n = useNote()
  useEffect(() => {
    if (!n.show) return
    // Longer messages stay longer.
    const timer = setTimeout(hideToast, Math.min(12000, 4000 + n.text.length * 60))
    return () => clearTimeout(timer)
  }, [n])
  return (
    <>
      <p className="unseen" role="status" aria-live="polite">
        {n.text}
      </p>
      {n.show && (
        <div className="toast" key={n.id}>
          <span aria-hidden="true">{n.text}</span>
          <button aria-label={t('toast.close')} onClick={hideToast}>
            ×
          </button>
        </div>
      )}
    </>
  )
}
