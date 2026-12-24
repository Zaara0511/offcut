import { Bed, Item, search } from './nest'
// Searches away from the page, sending back each better layout as it's found.
self.onmessage = (e: MessageEvent<{ bed: Bed; items: Item[]; seed: number; longest: number }>) => {
  const { bed, items, seed, longest } = e.data,
    t0 = performance.now()
  let won = t0,
    told = 0
  for (const s of search(bed, items, [], seed)) {
    const t = performance.now()
    if (s.better) won = t
    // Give up once nothing has improved for a while.
    const done = items.length < 2 || t - t0 > longest || (t - won > longest * 0.4 && s.tries > 200)
    if (s.better || done || t - told > 150) {
      told = t
      postMessage({ tries: s.tries, done, best: s.better || done ? s.best : null })
    }
    if (done) break
  }
}
