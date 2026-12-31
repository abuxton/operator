import { Component, type ReactNode } from 'react'
import screen from '../screens/Screen.module.css'
import styles from './Shell.module.css'

/** Catches errors from one screen, so the sidebar and the other screens keep working. */
export class ScreenBoundary extends Component<{ label: string; children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {}

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) }
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div className={screen.screen} role="alert">
        <h1>{this.props.label} STOPPED WORKING</h1>
        <p>The other screens still work. Reload Operator to try this one again.</p>
        <p className={screen.dim}>{error.message}</p>
        <button className={styles.reload} onClick={() => window.location.reload()}>Reload Operator</button>
      </div>
    )
  }
}
