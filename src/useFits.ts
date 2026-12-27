import { useEffect, useState } from 'react'
import { Cloth } from './data'
import { Answer, Job, answer } from './fits'
import FitsWorker from './fits.worker?worker&inline'
import { patternsNow } from './library'

/** Runs the jobs away from the page. Returns a function that stops them. */
function run(cloth: Cloth, jobs: Job[], onOne: (key: string, a: Answer | null) => void, onEnd: () => void) {
  let live = true,
    w: Worker | null = null
  const here = () => {
    let i = 0
    const next = () => {
      if (!live) return
      if (i >= jobs.length) return onEnd()
      const j = jobs[i++]
      onOne(j.key, answer(j, cloth))
      setTimeout(next)
    }
    setTimeout(next, 30)
  }
  try {
    w = new FitsWorker()
    let heard = false
    w.onmessage = e => {
      heard = true
      if (!live) return
      if (e.data.end) {
        w?.terminate()
        onEnd()
      } else onOne(e.data.key, e.data.out)
    }
    w.onerror = () => {
      w?.terminate()
      if (live && !heard) here()
      else if (live) onEnd()
    }
    // The photo isn't needed to measure anything, and is slow to copy.
    w.postMessage({ cloth: { ...cloth, photo: undefined }, jobs, patterns: patternsNow() })
  } catch {
    here()
  }
  return () => {
    live = false
    w?.terminate()
  }
}
type State = { jobs: Job[] | null; cloth: Cloth | null; got: Record<string, Answer | null>; busy: boolean }
/** Answers so far, by job key. undefined means not known yet. Pass memoised jobs, or null for nothing to do. */
export function useFits(cloth: Cloth | null, jobs: Job[] | null) {
  const [s, set] = useState<State>({ jobs: null, cloth: null, got: {}, busy: false })
  useEffect(() => {
    if (!cloth || !jobs?.length) return
    const got: State['got'] = {}
    let stop = () => {}
    // A short wait, so holding down + doesn't start a search for every step.
    const timer = setTimeout(() => {
      stop = run(
        cloth,
        jobs,
        (key, a) => {
          got[key] = a
          set({ jobs, cloth, got: { ...got }, busy: true })
        },
        () => set({ jobs, cloth, got: { ...got }, busy: false }),
      )
    }, 60)
    return () => {
      clearTimeout(timer)
      stop()
    }
  }, [cloth, jobs])
  // An old answer is never shown for a new question.
  const fresh = s.jobs === jobs && s.cloth === cloth
  return {
    got: (fresh ? s.got : {}) as Record<string, Answer | null | undefined>,
    busy: !!cloth && !!jobs?.length && (!fresh || s.busy),
  }
}
