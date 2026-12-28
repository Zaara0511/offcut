// Hands a finished file to the person. Hosted pages must ask their host; a page you run yourself can download directly.
import { t } from './i18n'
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
    if (!d) return t('save.view')
    try {
      await d.save({ filename, data })
      return t('save.done', { file: filename })
    } catch (e) {
      const c = (e as { code?: string }).code
      return c === 'declined'
        ? t('save.not')
        : c === 'rate_limited'
          ? t('save.wait')
          : c === 'host_unavailable'
            ? t('save.app')
            : t('save.here')
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(data)
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  return t('save.done', { file: filename })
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
