import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { formatAgo, formatTokens } from '../../../core/format'
import type { SkillFact } from '../../../core/skill-review'
import type { Skill, SkillDetail } from '../../../core/skills'
import { goToSection } from '../../rain/targets'
import { AgentMark } from '../../shell/AgentMark'
import { NavigationContext } from '../../shell/navigation-context'
import { reasonOf } from '../../shell/reason'
import { useNow } from '../../shell/useNow'
import type { AgentLook } from '../../shell/usePlugins'
import sessions from '../Sessions/Sessions.module.css'
import { ReviewTag, With } from './SkillRow'
import styles from './Skills.module.css'
import { Source } from './Source'
import { count, FACTS, lineId, LINES_AT_FIRST, sourceOf, UNREAD } from './words'

/** One skill: what is worth reading in it, and every file as plain source. */
export function SkillPage({ skill, placeDir, agent, others, used, onReviewed, onBack }: {
  skill: Skill
  placeDir?: string
  agent?: AgentLook
  others: AgentLook[]
  used: number
  /** It is marked, so the list should be read again. */
  onReviewed(): Promise<void>
  onBack(): void
}) {
  const goTo = useContext(NavigationContext)
  const now = useNow()
  const [detail, setDetail] = useState<SkillDetail | null>(null)
  const [problem, setProblem] = useState('')
  const [open, setOpen] = useState(new Set([0]))
  const [whole, setWhole] = useState(new Set<number>())
  const [target, setTarget] = useState<{ id: string } | null>(null)
  const name = useRef<HTMLHeadingElement>(null)
  useEffect(() => { name.current?.focus({ preventScroll: true }) }, [])

  useEffect(() => {
    let current = true
    window.operator.skills.detail(skill.key).then((next) => { if (current) { setDetail(next); setProblem('') } }, (error) => { if (current) setProblem(reasonOf(error)) })
    return () => { current = false }
  }, [skill.key, skill.hash, skill.modifiedAt])

  useLayoutEffect(() => { if (target) goToSection(target.id) }, [target])
  const show = ({ file, line = 1 }: SkillFact) => {
    const index = detail!.files.findIndex((each) => each.name === file)
    setOpen((now) => new Set(now).add(index))
    if (line > LINES_AT_FIRST) setWhole((now) => new Set(now).add(index))
    setTarget({ id: detail!.files[index].text === null ? `skill-file-${index}` : lineId(index, line) })
  }
  const mark = () => void window.operator.skills.markReviewed(skill.key, detail!.hash).then(onReviewed).then(() => setProblem(''), (error) => setProblem(reasonOf(error)))

  const facts: [string, React.ReactNode][] = [
    ['From', sourceOf(skill, placeDir) || 'this project'],
    ['Loaded by', <>{agent && <><b style={{ color: agent.color }} aria-hidden="true"><AgentMark {...agent} /></b> {agent.name}</>} <With others={others} /></>],
    ['Folder', skill.folder],
    ['Changed', formatAgo(skill.modifiedAt, now)],
    ['Size', `about ${formatTokens(skill.estimatedTokens)} tokens when it loads`],
  ]
  return (
    <article className={styles.page} aria-labelledby="skill-name">
      <button className={sessions.button} onClick={onBack}>BACK</button>
      <header>
        <h2 ref={name} id="skill-name" tabIndex={-1}>{skill.name}</h2>
        <ReviewTag review={skill.review} />
      </header>
      {problem && <p role="alert" className={sessions.problem}>ERROR: {problem}</p>}
      <p className={styles.lead}>{skill.description || 'It doesn’t say what it is for.'}</p>
      <dl>{facts.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>
      {used > 0 && (
        <button className={sessions.button} onClick={() => goTo('sessions', { skill: skill.name, agent: skill.agent, pluginName: skill.pluginName })}>USED IN {count(used, 'session').toUpperCase()}</button>
      )}

      {!detail && !problem && <p className={sessions.dim}>Reading the skill…</p>}
      {detail && (
        <>
          <section id="skill-facts">
            <h3>Worth reading</h3>
            {detail.facts.length ? (
              <>
                <p className={sessions.dim}>Found by fixed rules. None of it means that the skill is bad, and there can be more.</p>
                <ul className={styles.factList}>
                  {detail.facts.map((fact, n) => {
                    const [tag, words] = FACTS[fact.kind]
                    const said = fact.kind === 'unread' ? `${fact.file}: ${UNREAD[fact.detail]}` : fact.detail
                    return (
                      <li key={n}>
                        <button onClick={() => show(fact)}>
                          <span className={styles.tag} data-fact={fact.kind}>{tag}</span>
                          <span><code>{said}</code> {fact.kind !== 'unread' && words}{fact.more ? `, and ${fact.more} more like it` : ''}</span>
                          <span className={styles.line}>{fact.file}{fact.line ? `, line ${fact.line}` : ''}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </>
            ) : <p>Nothing flagged. Read it before you trust it.</p>}
          </section>

          <section id="skill-files">
            <h3>{count(detail.files.length, 'file')}</h3>
            {detail.files.map((file, n) => (
              <div key={file.name} id={`skill-file-${n}`}>
                <Source file={file} index={n} open={open.has(n)} whole={whole.has(n)}
                  flagged={new Set(detail.facts.flatMap((fact) => (fact.file === file.name && fact.line && fact.kind !== 'url' ? [fact.line] : [])))}
                  onToggle={() => setOpen((now) => { const next = new Set(now); if (!next.delete(n)) next.add(n); return next })}
                  onWhole={() => setWhole((now) => new Set(now).add(n))} />
              </div>
            ))}
          </section>

          <section id="skill-review" aria-live="polite">
            {!detail.hash ? <p>Operator reads up to 200 files and 5 MB of a skill. This one has more, so it can’t be marked as reviewed: you would be marking files that you didn’t see here.</p>
              : skill.review === 'reviewed' ? <p>You reviewed it as it is now. If a file changes, Operator says so.</p>
                : <button className={`${sessions.button} ${styles.main}`} onClick={mark}>MARK REVIEWED</button>}
          </section>
        </>
      )}
    </article>
  )
}
