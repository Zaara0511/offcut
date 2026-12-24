import { Component, ReactNode } from 'react'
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
        <h1>Something slipped off the table</h1>
        <p>Your saved scraps, patterns and customers are safe. Reloading usually fixes it.</p>
        <button className="cta" onClick={() => location.reload()}>
          Reload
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
          Clear the table and reload
        </button>
      </main>
    )
  }
}
