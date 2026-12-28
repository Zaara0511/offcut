import { Component, ReactNode } from 'react'
import { t } from './i18n'
/** If something breaks, say so plainly and offer a way back, instead of leaving a blank page. */
export class Guard extends Component<{ children: ReactNode }, { broke: boolean }> {
  state = { broke: false }
  static getDerivedStateFromError() {
    return { broke: true }
  }
  componentDidCatch(e: Error) {
    console.error(e)
  }
  render() {
    if (!this.state.broke) return this.props.children
    return (
      <main className="oops">
        <h1>{t('oops.title')}</h1>
        <p>{t('oops.body')}</p>
        <button className="cta" onClick={() => location.reload()}>
          {t('oops.reload')}
        </button>
        <button
          className="cta two"
          onClick={() => {
            try {
              localStorage.removeItem('offcut-table-v2')
            } catch {
              /* nothing to clear */
            }
            location.reload()
          }}
        >
          {t('oops.clear')}
        </button>
      </main>
    )
  }
}
