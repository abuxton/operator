import { useEffect, useState } from 'react'
import { mustBeRead, type Changed, type InstallPlan } from '../../../../core/installing'
import type { SkillPlace } from '../../../../core/skills'
import type { Staged, StagedSkill } from '../../../../core/staging'
import { CopyButton } from '../../../shell/CopyButton'
import { reasonOf } from '../../../shell/reason'
import type { AgentLook } from '../../../shell/usePlugins'
import sessions from '../../Sessions/Sessions.module.css'
import { count } from '../words'
import styles from './Install.module.css'

const list = (words: string[]) => words.join(', ').replace(/, ([^,]*)$/, ' and $1')

/** The last step before anything changes: what runs, what it touches, and how to undo it. */
export function Confirm({ staged, chosen, plan, place, agentIds, names, agents, onDone }: {
  staged: Staged
  chosen: StagedSkill[]
  plan: InstallPlan
  place?: SkillPlace
  agentIds: string[]
  names: string[]
  agents: Map<string, AgentLook>
  onDone(changed: Changed[]): Promise<void>
}) {
  const [command, setCommand] = useState('')
  const [read, setRead] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const ids = chosen.map(({ id }) => id)
  const key = ids.join()
  const placeId = place?.id ?? ''
  useEffect(() => {
    window.operator.skills.command(staged.id, key.split(','), agentIds, placeId).then(setCommand, (error) => setProblem(reasonOf(error)))
  }, [staged.id, key, agentIds, placeId])

  const toRead = chosen.filter(mustBeRead)
  const unread = chosen.filter(({ reviewed }) => !reviewed)
  const ready = (!toRead.length || read) && !busy
  const where = place?.dir ? place.name : 'every project'
  const install = () => {
    setBusy(true)
    setProblem('')
    window.operator.skills.install(staged.id, ids, agentIds, placeId).then(onDone).catch((error) => { setProblem(reasonOf(error)); setBusy(false) })
  }
  return (
    <div className={styles.confirm}>
      <p><b>{list(chosen.map(({ name }) => name))}</b> for {list(names)} in {where}.</p>
      {unread.length > 0 && <p className={styles.warning}>You haven’t marked {unread.length === chosen.length && chosen.length > 1 ? 'any of them' : list(unread.map(({ name }) => name))} as reviewed.</p>}
      <h3>What runs</h3>
      <div className={styles.command}><code>{command}</code><CopyButton className={sessions.button} text={command} /></div>
      <h3>What changes</h3>
      <ul>
        {plan.folders.map((folder) => <li key={folder}><code>{folder}</code></li>)}
        <li><code>{plan.list}</code>, the list of what is installed {place?.dir ? 'in this project' : 'for every project'}</li>
      </ul>
      {plan.also.length > 0 && <p>{list(plan.also.map((id) => agents.get(id)?.name ?? id))} also {plan.also.length === 1 ? 'reads' : 'read'} one of these folders, so {plan.also.length === 1 ? 'it gets' : 'they get'} {count(chosen.length, 'skill')} too.</p>}
      <p>Operator compares what arrives with what you saw here. If it differs, that skill is taken out again. To undo it later, open the skill in SKILLS and press REMOVE.</p>
      {toRead.length > 0 && (
        <label className={styles.read}>
          <input type="checkbox" checked={read} onChange={(event) => setRead(event.target.checked)} />
          <span>I’ve read what {toRead.length === 1 ? `${toRead[0].name} can do` : `these can do: ${list(toRead.map(({ name }) => name))}`}. {toRead.length === 1 ? 'It was' : 'Each was'} flagged, checked by nobody, or can run something.</span>
        </label>
      )}
      {problem && <p role="alert" className={sessions.problem}>ERROR: {problem}</p>}
      <button className={`${sessions.button} ${styles.main}`} aria-disabled={!ready} onClick={() => { if (ready) install() }}>
        {busy ? 'INSTALLING…' : chosen.length > 1 ? `INSTALL ${chosen.length} SKILLS` : `INSTALL FOR ${list(names).toUpperCase()} ${place?.dir ? `IN ${place.name}` : 'EVERYWHERE'}`}
      </button>
    </div>
  )
}
