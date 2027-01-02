import { useState } from 'react'
import type { PackageChange, PackagePlan } from '../../../../core/packages'
import { CopyButton } from '../../../shell/CopyButton'
import { reasonOf } from '../../../shell/reason'
import sessions from '../../Sessions/Sessions.module.css'
import styles from '../install/Install.module.css'
import { usePlan } from './usePlan'

/** The last step before a package is installed or updated: what runs, and the person's word that they read it. Nobody rates packages, so that is always asked. */
export function Change({ plan, name, action, busyWords, children, onDone }: {
  plan: PackagePlan
  name: string
  /** What the button says, such as INSTALL, and what it says while it does it. */
  action: string
  busyWords: string
  /** What changes, and how to undo it. */
  children: React.ReactNode
  onDone(change: PackageChange): Promise<void>
}) {
  const [read, setRead] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const lines = usePlan(plan, setProblem)
  const ready = read && !busy && lines !== null
  const go = () => {
    setBusy(true)
    setProblem('')
    window.operator.packages.change(plan).then(onDone).catch((error) => { setProblem(reasonOf(error)); setBusy(false) })
  }
  return (
    <>
      <h3>What runs</h3>
      {(lines ?? []).map((line) => <div key={line} className={styles.command}><code>{line}</code><CopyButton className={sessions.button} text={line} /></div>)}
      <h3>What changes</h3>
      {children}
      <label className={styles.read}>
        <input type="checkbox" checked={read} onChange={(event) => setRead(event.target.checked)} />
        <span>I’ve read what {name} can do. Nobody rated it.</span>
      </label>
      {problem && <p role="alert" className={sessions.problem}>ERROR: {problem}</p>}
      <button className={`${sessions.button} ${styles.main}`} aria-disabled={!ready} onClick={() => { if (ready) go() }}>{busy ? busyWords : action}</button>
    </>
  )
}
