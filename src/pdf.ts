// A very small PDF writer. Everything is drawn in centimetres from the top-left
// corner of the page, so what is measured on screen is what comes out on paper.
import { Pt } from './geometry'

const CM = 72 / 2.54
const WIDTHS =
  '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'
    .split(' ')
    .map(Number)
export type Ink = [number, number, number]
type Style = { line?: Ink; fill?: Ink; width?: number; dash?: number[] }
type TextStyle = { bold?: boolean; ink?: Ink; align?: 'left' | 'middle'; turn?: number }
/** Draws words the built-in fonts can't, such as names in Hindi. Supplied by the browser. */
export type Raster = (words: string, bold: boolean) => { jpeg: Uint8Array; w: number; h: number } | null
const n = (v: number) => String(Math.round(v * 1e4) / 1e4)
const rgb = (c: Ink) => c.map(v => n(v / 255)).join(' ')

export class Pdf {
  private pages: { w: number; h: number; ops: string[] }[] = []
  private images: { jpeg: Uint8Array; w: number; h: number }[] = []
  constructor(
    private title: string,
    private raster?: Raster,
  ) {}
  private get ops() {
    return this.pages[this.pages.length - 1].ops
  }
  get count() {
    return this.pages.length
  }

  page(w = 21, h = 29.7) {
    this.pages.push({ w, h, ops: [`${n(CM)} 0 0 ${n(-CM)} 0 ${n(h * CM)} cm 1 j 1 J`] })
  }
  /** Draws a path. Closed unless `open` is set. */
  path(p: Pt[], s: Style, open = false) {
    if (p.length < 2) return
    this.ops.push(
      `q ${s.line ? `${rgb(s.line)} RG ${n(s.width ?? 0.03)} w [${(s.dash ?? []).map(n).join(' ')}] 0 d` : ''} ${s.fill ? `${rgb(s.fill)} rg` : ''} ${p.map(([x, y], i) => `${n(x)} ${n(y)} ${i ? 'l' : 'm'}`).join(' ')} ${open ? 'S' : s.fill && s.line ? 'b' : s.fill ? 'f' : 's'} Q`,
    )
  }
  box(x: number, y: number, w: number, h: number, s: Style) {
    this.path(
      [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ],
      s,
    )
  }
  /** Everything drawn inside `draw` is cut off at the box. */
  clip(x: number, y: number, w: number, h: number, draw: () => void) {
    this.ops.push(`q ${n(x)} ${n(y)} ${n(w)} ${n(h)} re W n`)
    draw()
    this.ops.push('Q')
  }
  width(t: string, size: number, bold = false) {
    let s = 0
    for (const c of t) s += WIDTHS[c.charCodeAt(0) - 32] ?? 556
    return (s / 1000) * size * (bold ? 1.06 : 1)
  }
  /** size is the letter height in cm. y is the baseline. */
  text(
    t: string,
    x: number,
    y: number,
    size: number,
    { bold = false, ink = [23, 35, 31], align = 'left', turn = 0 }: TextStyle = {},
  ) {
    const a = (turn * Math.PI) / 180,
      c = Math.cos(a),
      s = Math.sin(a)
    if (/[^\x20-\x7e\xa1-\xff]/.test(t)) {
      const im = this.raster?.(t, bold)
      if (im) {
        const h = size * 1.5,
          w = (h * im.w) / im.h,
          dx = align === 'middle' ? -w / 2 : 0,
          dy = size * 0.42
        this.images.push(im)
        this.ops.push(
          `q ${n(c)} ${n(s)} ${n(-s)} ${n(c)} ${n(x)} ${n(y)} cm ${n(w)} 0 0 ${n(-h)} ${n(dx)} ${n(dy)} cm /I${this.images.length - 1} Do Q`,
        )
        return
      }
      t = t.replace(/[^\x20-\x7e\xa1-\xff]+/g, '?')
    }
    const dx = align === 'middle' ? -this.width(t, size, bold) / 2 : 0
    this.ops.push(
      `BT /F${bold ? 2 : 1} ${n(size)} Tf ${rgb(ink)} rg ${n(c)} ${n(s)} ${n(s)} ${n(-c)} ${n(x + dx * c)} ${n(y + dx * s)} Tm (${t.replace(/[\\()]/g, '\\$&')}) Tj ET`,
    )
  }
  /** Finishes the file. */
  bytes(): Uint8Array<ArrayBuffer> {
    const parts: Uint8Array[] = [],
      at: number[] = []
    let size = 0
    const add = (d: string | Uint8Array) => {
      const b = typeof d === 'string' ? Uint8Array.from(d, c => c.charCodeAt(0) & 255) : d
      parts.push(b)
      size += b.length
    }
    const obj = (id: number, body: string, data?: string | Uint8Array) => {
      at[id] = size
      add(`${id} 0 obj\n${data ? body.replace('>>', `/Length ${data.length}>>`) : body}\n`)
      if (data) {
        add('stream\n')
        add(data)
        add('\nendstream\n')
      }
      add('endobj\n')
    }
    const im = (i: number) => 6 + i,
      pg = (i: number) => 6 + this.images.length + i * 2,
      total = 6 + this.images.length + this.pages.length * 2
    add('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')
    // PrintScaling None asks the printer dialog not to shrink the pages.
    obj(1, '<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</PrintScaling/None>>>>')
    obj(2, `<</Type/Pages/Count ${this.pages.length}/Kids[${this.pages.map((_, i) => `${pg(i)} 0 R`).join(' ')}]>>`)
    obj(3, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>')
    obj(4, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>')
    obj(5, `<</Title(${this.title.replace(/[^\x20-\x7e]/g, '').replace(/[\\()]/g, '')})/Creator(Offcut)>>`)
    this.images.forEach((m, i) =>
      obj(
        im(i),
        `<</Type/XObject/Subtype/Image/Width ${m.w}/Height ${m.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode>>`,
        m.jpeg,
      ),
    )
    const res = `<</Font<</F1 3 0 R/F2 4 0 R>>${this.images.length ? `/XObject<<${this.images.map((_, i) => `/I${i} ${im(i)} 0 R`).join('')}>>` : ''}>>`
    this.pages.forEach((p, i) => {
      obj(
        pg(i),
        `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${n(p.w * CM)} ${n(p.h * CM)}]/Resources${res}/Contents ${pg(i) + 1} 0 R>>`,
      )
      obj(pg(i) + 1, '<<>>', p.ops.join('\n'))
    })
    const xref = size
    add(
      `xref\n0 ${total}\n0000000000 65535 f \n${Array.from({ length: total - 1 }, (_, i) => `${String(at[i + 1]).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${total}/Root 1 0 R/Info 5 0 R>>\nstartxref\n${xref}\n%%EOF`,
    )
    const out = new Uint8Array(size)
    let o = 0
    for (const p of parts) {
      out.set(p, o)
      o += p.length
    }
    return out
  }
}
