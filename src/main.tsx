import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { Guard } from './Guard'
import { openLibrary } from './library'
import Landing from './Landing'
import './styles.css'
import { Toasts } from './toast'

const seen = () => {
  try {
    return !!localStorage.getItem('offcut-table-v2')
  } catch {
    return false
  }
}
const view = () =>
  location.hash === '#table' || location.hash === '#scan'
    ? 'table'
    : location.hash === '#about' || !seen()
      ? 'land'
      : 'table'
/** First-time visitors see the landing page. Anyone who has used the table goes straight back to it. */
function Root() {
  const [at, setAt] = useState(view)
  useEffect(() => {
    const f = () => {
      setAt(view())
      scrollTo(0, 0)
    }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  return at === 'land' ? (
    <Landing
      go={to => {
        location.hash = to
      }}
    />
  ) : (
    <App
      startScan={location.hash === '#scan'}
      home={() => {
        location.hash = '#about'
      }}
    />
  )
}
openLibrary().finally(() =>
  createRoot(document.getElementById('root')!).render(
    <Guard>
      <Root />
      <Toasts />
    </Guard>,
  ),
)
