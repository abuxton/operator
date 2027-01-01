import { useState } from 'react'
import type { UpdateStatus } from '../../../core/api'
import type { PluginStatus } from '../../../core/plugins'
import { issueLink } from '../../../core/support'
import { reasonOf } from '../../shell/reason'
import { problemWords } from '../problem-words'
import { CheckAgain } from './CheckAgain'
import styles from './Plugins.module.css'
import type { SectionId } from './sections'

const HELP: Partial<Record<SectionId, string>> = {
  'plugin-requirements': 'WHAT IT NEEDS',
  'plugin-changes': 'WHAT TO DO',
  'plugin-settings': 'SETTINGS',
}

interface Props {
  platform: Pick<PluginStatus, 'name' | 'state' | 'problem' | 'reason'>
  /** The part of its page that helps. */
  help?: SectionId
  onHelp?(section: SectionId): void
  /** On the page itself, which shows its requirements and CHECK AGAIN anyway. */
  onPage?: boolean
}

/** Why a platform doesn't work, and what to do about it. */
export function Problem({ platform, help, onHelp, onPage = false }: Props) {
  const { name, state, problem } = platform
  const words = problemWords(platform)
  if (!words) return null
  const lead = help && !(onPage && help === 'plugin-requirements')
    && <button className={styles.action} aria-label={`${HELP[help]}: ${name}`} onClick={() => onHelp?.(help)}>{HELP[help]}</button>
  return (
    <>
      <p className={styles.reason} data-state={state}>{words}</p>
      {problem === 'no-data' && <p className={styles.facts}>Start a session and it will appear here.</p>}
      {problem === 'not-installed' && !onPage ? <CheckAgain>{lead}</CheckAgain> : lead && <div className={styles.step}>{lead}</div>}
      {problem === 'unreadable' && <NewerVersion name={name} />}
    </>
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
