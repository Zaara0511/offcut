import { Hints, Pixels, findSheet, trace } from './vision'
// Heavy work happens here so the page never freezes.
type Job = { id: number; img: Pixels; hints?: Hints }
self.onmessage = (e: MessageEvent<Job>) => {
  const { id, img, hints } = e.data
  let out = null
  try {
    out = hints ? trace(img, hints) : findSheet(img)
  } catch {
    /* reported as not found */
  }
  postMessage({ id, out })
}
