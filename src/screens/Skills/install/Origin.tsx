import { useEffect, useState } from 'react'
import { formatAgo } from '../../../../core/format'
import type { Origin as From, UpdateCheck } from '../../../../core/installing'
import type { Skill } from '../../../../core/skills'
import { Confirm as Ask } from '../../../ascii/Confirm'
import { reasonOf } from '../../../shell/reason'
import { useNow } from '../../../shell/useNow'
import { ExternalLink } from '../../../shell/ExternalLink'
import sessions from '../../Sessions/Sessions.module.css'
import type { InstallStart } from './Install'
import styles from './Install.module.css'

const ANSWER: Record<UpdateCheck['state'], string> = {
  current: 'It is the newest version.', available: 'There is a newer version.', missing: 'It is no longer in its source.', unknown: 'The skills tool can’t tell.',
}

/** Where an installed skill came from, and what can be done with it: see its collection, update it, remove it. */
export function Origin({ skill, others, onInstall, onRemoved }: {
  skill: Skill
  /** The names of all the agents that lose it when it is removed. */
  others: string[]
  onInstall(start: Omit<InstallStart, 'placeId'>): void
  onRemoved(): Promise<void>
}) {
  const now = useNow()
  const [origin, setOrigin] = useState<From | null>(null)
  const [check, setCheck] = useState<UpdateCheck | 'busy' | null>(null)
  const [asking, setAsking] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [problem, setProblem] = useState('')
  const fail = (error: unknown) => setProblem(reasonOf(error))
  useEffect(() => {
    let current = true
    window.operator.skills.origin(skill.key).then((next) => { if (current) setOrigin(next) }, (error) => { if (current) fail(error) })
    return () => { current = false }
  }, [skill.key, skill.hash])

  const look = () => {
    setCheck('busy')
    setProblem('')
    window.operator.skills.checkUpdate(skill.key).then(setCheck, (error) => { setCheck(null); fail(error) })
  }
  const remove = () => {
    setAsking(false)
    setRemoving(true)
    window.operator.skills.remove(skill.key).then(onRemoved).catch((error) => { setRemoving(false); fail(error) })
  }
  return (
    <section id="skill-origin" className={styles.origin}>
      <h3>Where it came from</h3>
      {origin && (origin.from ? (
        <p>
          <b>{origin.from}</b>{origin.commit && `, at ${origin.commit.slice(0, 7)}`}{origin.updatedAt && `, installed ${formatAgo(origin.updatedAt, now)}`}.
          {origin.links && <> <ExternalLink href={origin.links.repository}>Open it on {new URL(origin.links.repository).hostname}</ExternalLink></>}
          {origin.links?.folder && <> <ExternalLink href={origin.links.folder}>Only this skill</ExternalLink></>}
        </p>
      ) : <p>It isn’t in a list of npx skills, so its source isn’t known and it can’t be updated.</p>)}
      {origin?.source?.kind === 'folder' && <p>It came from a folder on this computer. The skills tool can’t update those: remove it and install it again.</p>}
      {origin && origin.others.length > 0 && <p>A different skill has the same name here: {origin.others.join(', ')}.{origin.from && ' The list of npx skills has only the name, so Operator can’t tell which of them it put there, and updates neither.'}</p>}
      {origin && (
        <div className={styles.picks}>
          {origin.source && <button className={sessions.button} onClick={() => onInstall({ source: origin.source!.source, skillId: origin.id })}>SEE ITS COLLECTION</button>}
          {origin.canUpdate && <button className={sessions.button} aria-disabled={check === 'busy'} onClick={() => { if (check !== 'busy') look() }}>CHECK FOR UPDATES</button>}
          {origin.canUpdate && check && check !== 'busy' && check.state === 'available' && (
            <button className={`${sessions.button} ${styles.main}`} onClick={() => onInstall({ source: origin.source!.source, skillId: origin.id, updating: skill })}>READ THE NEW VERSION</button>
          )}
          <button className={sessions.button} aria-disabled={removing} onClick={() => { if (!removing) setAsking(true) }}>{removing ? 'REMOVING…' : 'REMOVE'}</button>
        </div>
      )}
      <p role="status">{check === 'busy' ? 'Looking…' : check && <>{ANSWER[check.state]}{check.why && ` ${check.why}.`}{check.changedHere && ' It was changed here since it was installed. An update would undo that.'}</>}</p>
      {problem && <p role="alert" className={sessions.problem}>ERROR: {problem}</p>}
      {asking && origin && (
        <Ask title={`Remove ${skill.name}?`} action="REMOVE" onConfirm={remove} onCancel={() => setAsking(false)}>
          {others.join(' and ')} {others.length === 1 ? 'loses' : 'lose'} it. {origin.others.length ? 'It goes to the bin' : origin.from ? 'This is deleted' : 'It goes to the bin, because npx skills didn’t install it'}: {origin.folders.join(', ')}.
          {origin.others.length > 0 && ` The different skill of the same name stays: ${origin.others.join(', ')}.${origin.from ? ' It leaves the list of npx skills, which then can’t update it.' : ''}`}
        </Ask>
      )}
    </section>
  )
}
