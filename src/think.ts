import { Bed, Item, Layout, search } from './nest'
import NestWorker from './nest.worker?worker&inline'

export type Step = { tries: number; best: Layout | null; done: boolean }
const LONGEST = 6000
/** Starts a layout search. Calls back with progress; returns a function that stops it. */
export function think(
  { poly, grain, roll, oneWay, flaws, gaps }: Bed,
  items: Item[],
  onStep: (s: Step) => void,
): () => void {
  const bed = { poly, grain, roll, oneWay, flaws, gaps },
    seed = 1 + Math.floor(Math.random() * 1e6)
  let live = true,
    w: Worker | null = null
  const stop = () => {
    live = false
    w?.terminate()
  }
  // If this browser won't run the worker, search in short bursts on the page instead.
  const here = () => {
    const s = search(bed, items, [], seed),
      t0 = performance.now()
    const burst = () => {
      if (!live) return
      const t = performance.now()
      let best: Layout | null = null,
        tries = 0,
        last: Layout | null = null
      do {
        const v = s.next()
        if (v.done) break
        tries = v.value.tries
        last = v.value.best
        if (v.value.better) best = last
      } while (performance.now() - t < 24)
      const done = performance.now() - t0 > LONGEST / 2 || items.length < 2
      onStep({ tries, best: done ? last : best, done })
      if (!done) setTimeout(burst, 12)
    }
    setTimeout(burst, 30)
  }
  try {
    w = new NestWorker()
    let heard = false
    w.onmessage = e => {
      heard = true
      if (live) onStep(e.data)
      if (e.data.done) stop()
    }
    w.onerror = () => {
      if (live && !heard) {
        w?.terminate()
        w = null
        here()
      }
    }
    w.postMessage({ bed, items, seed, longest: LONGEST })
  } catch {
    here()
  }
  return stop
}
