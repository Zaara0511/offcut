// Hands a finished file to the person. Hosted pages must ask their host; a page you run yourself can download directly.
import { Raster } from './pdf'
type Downloads = { save(r: { filename: string; data: Blob }): Promise<unknown> }
type Host = { use(name: string): Promise<Downloads | null> }
const host = () => (window as unknown as { claude?: Host }).claude
let ready: Promise<Downloads | null> | undefined
export const prepareSaving = () => {
  const h = host()
  if (h && !ready) ready = h.use('downloads').catch(() => null)
  return ready
}
const clean = (s: string) =>
  s
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{M}\p{N} ._-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Returns what to tell the person. */
export async function saveFile(name: string, ext: string, data: Blob): Promise<string> {
  const filename = `${clean(name).slice(0, 80) || 'Offcut'}.${ext}`
  if (host()) {
    const d = await Promise.race([prepareSaving()!, new Promise<null>(r => setTimeout(() => r(null), 8000))])
    if (!d) return "This view can't save files. Open the page in a browser on your own account and try again."
    try {
      await d.save({ filename, data })
      return `Saved ${filename}.`
    } catch (e) {
      const c = (e as { code?: string }).code
      return c === 'declined'
        ? 'Not saved.'
        : c === 'rate_limited'
          ? 'Please wait a moment, then try again.'
          : c === 'host_unavailable'
            ? "This app can't save files. Open the page in a browser or on a computer."
            : "The file couldn't be saved here. Try opening the page in a browser."
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(data)
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  return `Saved ${filename}.`
}
/** Draws words in any script as a small picture for the PDF. */
export const raster: Raster = (words, bold) => {
  const c = document.createElement('canvas'),
    x = c.getContext('2d')!,
    font = `${bold ? 700 : 400} 80px Mukta, sans-serif`
  x.font = font
  c.width = Math.ceil(x.measureText(words).width) + 8
  c.height = 120
  x.fillStyle = '#fff'
  x.fillRect(0, 0, c.width, c.height)
  x.font = font
  x.fillStyle = '#17231f'
  x.fillText(words, 4, 86)
  return {
    jpeg: Uint8Array.from(atob(c.toDataURL('image/jpeg', 0.9).split(',')[1]), q => q.charCodeAt(0)),
    w: c.width,
    h: c.height,
  }
}
