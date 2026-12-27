import { Cloth } from './data'
import { Job, answer } from './fits'
import { setMine } from './garments'
import { MyPattern, toGarment } from './patterns'
// Tries garments away from the page, sending back each answer as it's found.
self.onmessage = (e: MessageEvent<{ cloth: Cloth; jobs: Job[]; patterns: MyPattern[] }>) => {
  const { cloth, jobs, patterns } = e.data
  setMine(patterns.map(toGarment))
  for (const j of jobs) postMessage({ key: j.key, out: answer(j, cloth) })
  postMessage({ end: true })
}
