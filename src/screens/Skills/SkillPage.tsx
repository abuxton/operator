import { useContext, useEffect, useRef, useState } from 'react'
import { formatAgo, formatTokens } from '../../../core/format'
import type { Skill, SkillDetail } from '../../../core/skills'
import { AgentMark } from '../../shell/AgentMark'
import { NavigationContext } from '../../shell/navigation-context'
import { reasonOf } from '../../shell/reason'
import { useNow } from '../../shell/useNow'
import type { AgentLook } from '../../shell/usePlugins'
import sessions from '../Sessions/Sessions.module.css'
import { NotLoadedTag, ReviewTag, With } from './SkillRow'
import styles from './Skills.module.css'
import type { InstallStart } from './install/Install'
import { Origin } from './install/Origin'
import { Review } from './Review'
import { count, sourceOf } from './words'

/** One skill: what is worth reading in it, and every file as plain source. */
export function SkillPage({ skill, placeDir, agent, others, used, onReviewed, onInstall, onRemoved, onBack }: {
  skill: Skill
  placeDir?: string
  agent?: AgentLook
  others: AgentLook[]
  used: number
  /** It is marked, so the list should be read again. */
  onReviewed(): Promise<void>
  /** Opens the collection that it came from. */
  onInstall(start: Omit<InstallStart, 'placeId'>): void
  onRemoved(): Promise<void>
  onBack(): void
}) {
  const goTo = useContext(NavigationContext)
  const now = useNow()
  const [detail, setDetail] = useState<SkillDetail | null>(null)
  const [problem, setProblem] = useState('')
  const name = useRef<HTMLHeadingElement>(null)
  useEffect(() => { name.current?.focus({ preventScroll: true }) }, [])

  useEffect(() => {
    let current = true
    window.operator.skills.detail(skill.key).then((next) => { if (current) { setDetail(next); setProblem('') } }, (error) => { if (current) setProblem(reasonOf(error)) })
    return () => { current = false }
  }, [skill.key, skill.hash, skill.modifiedAt])

  const mark = () => void window.operator.skills.markReviewed(skill.key, detail!.hash).then(onReviewed).then(() => setProblem(''), (error) => setProblem(reasonOf(error)))

  const facts: [string, React.ReactNode][] = [
    ['From', sourceOf(skill, placeDir) || 'this project'],
    [skill.notLoaded ? 'Found by' : 'Loaded by', <>{agent && <><b style={{ color: agent.color }} aria-hidden="true"><AgentMark {...agent} /></b> {agent.name}</>} <With others={others} /></>],
    ['Folder', skill.folder],
    ['Changed', formatAgo(skill.modifiedAt, now)],
    ['Size', `about ${formatTokens(skill.estimatedTokens)} tokens when it loads`],
  ]
  return (
    <article className={styles.page} aria-labelledby="skill-name">
      <button className={sessions.button} onClick={onBack}>BACK</button>
      <header>
        <h2 ref={name} id="skill-name" tabIndex={-1}>{skill.name}</h2>
        <NotLoadedTag notLoaded={skill.notLoaded} /> <ReviewTag review={skill.review} />
      </header>
      {problem && <p role="alert" className={sessions.problem}>ERROR: {problem}</p>}
      {skill.notLoaded && <p className={styles.lead}>{skill.notLoaded}</p>}
      <p className={styles.lead}>{skill.description || 'It doesn’t say what it is for.'}</p>
      <dl>{facts.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>
      {used > 0 && (
        <button className={sessions.button} onClick={() => goTo('sessions', { skill: skill.name, agent: skill.agent, pluginName: skill.pluginName })}>USED IN {count(used, 'session').toUpperCase()}</button>
      )}

      {skill.removable && <Origin skill={skill} others={[agent, ...others].flatMap((each) => each?.name ?? [])} onInstall={onInstall} onRemoved={onRemoved} />}

      {!detail && !problem && <p className={sessions.dim}>Reading the skill…</p>}
      {detail && (
        <>
          <Review detail={detail} />
          <section id="skill-review" aria-live="polite">
            {!detail.hash ? <p>Operator reads up to 200 files and 5 MB of a skill. This one has more, so it can’t be marked as reviewed: you would be marking files that you didn’t see here.</p>
              : skill.reviewedWith ? <p>You reviewed all of {skill.reviewedWith}, which brought it. If a file in that changes, Operator says so.</p>
                : skill.review === 'reviewed' ? <p>You reviewed it as it is now. If a file changes, Operator says so.</p>
                : <button className={`${sessions.button} ${styles.main}`} onClick={mark}>MARK REVIEWED</button>}
          </section>
        </>
      )}
    </article>
  )
}
