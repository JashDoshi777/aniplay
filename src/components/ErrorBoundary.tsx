import { Component, type ReactNode } from 'react'

/** After a new release, an open page may ask for files that no longer exist. Reload once. */
function reloadIfOutdated(error: Error) {
  if (!/dynamically imported module|module script failed|preload CSS/i.test(error.message) || !navigator.onLine) return
  if (Date.now() - Number(sessionStorage.getItem('aniplay:reloaded')) < 30_000) return
  sessionStorage.setItem('aniplay:reloaded', String(Date.now()))
  location.reload()
}

/** A crash on one page shows a way out instead of a blank screen. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidCatch(error: Error) {
    reloadIfOutdated(error)
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="failed glass" role="alert">
        <p>Something went wrong on this page.</p>
        <button className="btn primary" onClick={() => location.reload()}>Reload</button>
        <a className="link" href="/">Go home</a>
      </div>
    )
  }
}
