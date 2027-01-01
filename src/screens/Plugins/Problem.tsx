import { useState } from 'react'
import type { UpdateStatus } from '../../../core/api'
import type { PluginStatus } from '../../../core/plugins'
import { issueLink } from '../../../core/support'
import { reasonOf } from '../../shell/reason'
import { problemWords } from '../problem-words'
import styles from './Plugins.module.css'

/** Why a platform doesn't work, and the one thing to do about it. */
export function Problem({ platform }: { platform: Pick<PluginStatus, 'name' | 'state' | 'problem' | 'reason' | 'settings'> }) {
  const { name, state, problem, settings } = platform
  const words = problemWords(platform)
  if (!words) return null
  return (
    <>
      <p className={styles.reason} data-state={state}>{words}</p>
      {problem === 'not-installed' && <CheckAgain />}
      {problem === 'no-data' && <p className={styles.facts}>Start a session and it will appear here.</p>}
      {problem === 'needs-setup' && settings.length > 0 && <p className={styles.facts}>Set it below, under Settings.</p>}
      {problem === 'unreadable' && <NewerVersion name={name} />}
    </>
  )
}

function CheckAgain() {
  const [said, setSaid] = useState<string>()
  const [busy, setBusy] = useState(false)
  const check = async () => {
    setBusy(true)
    // Once it is found, this goes.
    setSaid(await window.operator.sessions.refresh().then(() => `Checked at ${new Date().toLocaleTimeString()}. It still isn't there.`, reasonOf))
    setBusy(false)
  }
  return (
    <div className={styles.step}>
      <button className={styles.action} aria-disabled={busy} onClick={() => { if (!busy) void check() }}>CHECK AGAIN</button>
      <span role="status" className={styles.facts}>{busy ? 'Checking...' : said}</span>
    </div>
  )
}

const NEWS: Record<Exclude<UpdateStatus['state'], 'newer'>, string> = {
  unknown: "Operator couldn't check.",
  newest: 'You have the newest Operator. Please report it.',
  failed: "GitHub couldn't be reached.",
}

/** A newer Operator may know the new form. If there is none, someone has to be told. */
function NewerVersion({ name }: { name: string }) {
  const [said, setSaid] = useState<string>()
  const [busy, setBusy] = useState(false)
  const check = async () => {
    setBusy(true)
    setSaid(await window.operator.updates.check().then(({ state, latest }) =>
      (state === 'newer' ? `Operator ${latest?.version} is out. Get it under SETTINGS, About.` : NEWS[state]), reasonOf))
    setBusy(false)
  }
  return (
    <div className={styles.step}>
      <button className={styles.action} aria-disabled={busy} onClick={() => { if (!busy) void check() }}>UPDATE CHECK</button>
      <button className={styles.action}
        onClick={() => void window.operator.app.openExternal(issueLink(`Operator can't read ${name}`)).catch(console.error)}>REPORT IT</button>
      <span role="status" className={styles.facts}>{busy ? 'Asking GitHub...' : said}</span>
    </div>
  )
}
