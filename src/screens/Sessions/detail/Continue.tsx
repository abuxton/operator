import { useEffect, useState } from 'react'
import styles from '../Sessions.module.css'

const SHOW_FOR_MS = 1500
const LABELS = { ready: 'COPY', copied: 'COPIED', failed: "COULDN'T COPY" }

/** The command that carries the session on. Shown whole, because part of it comes from the session's own data. */
export function Continue({ command, running }: { command: string; running: boolean }) {
  const [state, setState] = useState<keyof typeof LABELS>('ready')
  useEffect(() => {
    if (state === 'ready') return
    const timer = setTimeout(() => setState('ready'), SHOW_FOR_MS)
    return () => clearTimeout(timer)
  }, [state])
  const copy = () => navigator.clipboard.writeText(command).then(() => setState('copied'), () => setState('failed'))
  return (
    <section id="session-continue">
      <h3>Continue in a terminal</h3>
      <code className={styles.command}>{command}</code>
      {running && <p className={styles.dim}>It is still running, so it may be open somewhere already.</p>}
      <button className={styles.button} onClick={() => void copy()}><span aria-live="polite">{LABELS[state]}</span></button>
    </section>
  )
}
