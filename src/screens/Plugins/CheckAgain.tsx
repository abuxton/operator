import { useState, type ReactNode } from 'react'
import { reasonOf } from '../../shell/reason'
import styles from './Plugins.module.css'

/** Looks for a client again. `found` says how it is now, so it follows what the check finds. */
export function CheckAgain({ found = "It still isn't there.", children }: { found?: string; children?: ReactNode }) {
  const [checked, setChecked] = useState<{ at: string } | { error: string }>()
  const [busy, setBusy] = useState(false)
  const check = async () => {
    setBusy(true)
    setChecked(await window.operator.sessions.refresh().then(() => ({ at: new Date().toLocaleTimeString() }), (error) => ({ error: reasonOf(error) })))
    setBusy(false)
  }
  return (
    <div className={styles.step}>
      {children}
      <button className={styles.action} aria-disabled={busy} onClick={() => { if (!busy) void check() }}>CHECK AGAIN</button>
      <span role="status" className={styles.facts}>
        {busy ? 'Checking...' : checked && ('error' in checked ? checked.error : `Checked at ${checked.at}. ${found}`)}
      </span>
    </div>
  )
}
