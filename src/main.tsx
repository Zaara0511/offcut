import { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { Guard } from './Guard'
import { openLibrary } from './library'
import Landing from './Landing'
import { t } from './i18n'
import { go, useAt } from './route'
import { useSettings } from './settings'
import './styles.css'
import { Toasts } from './toast'

/** The guided app, or the page that explains it. */
const Root = () => {
  const { lang } = useSettings()
  useEffect(() => {
    document.title = t('page.title')
  }, [lang])
  return useAt() === 'about' ? <Landing go={go} /> : <App />
}
openLibrary().finally(() =>
  createRoot(document.getElementById('root')!).render(
    <Guard>
      <Root />
      <Toasts />
    </Guard>,
  ),
)
