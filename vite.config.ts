import { Plugin, defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
/** Moves the script below the page's first words, so they show while the rest is still arriving. */
const wordsFirst = (): Plugin => ({
  name: 'words-first',
  enforce: 'post',
  generateBundle(_, files) {
    const f = files['index.html']
    if (f?.type !== 'asset') return
    const h = String(f.source),
      a = h.indexOf('<script type="module"'),
      b = h.lastIndexOf('</script>') + 9
    if (a > 0) f.source = h.slice(0, a) + h.slice(b).replace('</body>', () => h.slice(a, b) + '\n</body>')
  },
})
// Everything is inlined into one index.html, so the app can be hosted anywhere.
export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile(), wordsFirst()],
  build: { minify: false },
})
