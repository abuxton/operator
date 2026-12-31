import { Component, type ReactNode } from 'react'
import { Ascii } from '../ascii/Ascii'
import { useStreamTargets } from '../rain/targets'
import screen from '../screens/Screen.module.css'
import styles from './Shell.module.css'

const NO_STREAMS: never[] = []

/** Catches errors from one screen, so the sidebar and the other screens keep working. */
export class ScreenBoundary extends Component<{ label: string; children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {}

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) }
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return <Stopped label={this.props.label} message={error.message} />
  }
}

function Stopped({ label, message }: { label: string; message: string }) {
  useStreamTargets(NO_STREAMS)
  return (
    <div className={screen.screen} role="alert">
      <Ascii art="error" label="A cord hanging out of its jack" />
      <h1>{label} STOPPED WORKING</h1>
      <p>The other screens still work. Reload Operator to try this one again.</p>
      <p className={screen.dim}>{message}</p>
      <button className={styles.reload} onClick={() => window.location.reload()}>Reload Operator</button>
    </div>
  )
}
