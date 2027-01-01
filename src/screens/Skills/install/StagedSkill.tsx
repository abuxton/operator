import { useEffect, useRef, useState } from 'react'
import type { SkillDetail } from '../../../../core/skills'
import type { Staged, StagedSkill } from '../../../../core/staging'
import { formatTokens } from '../../../../core/format'
import { reasonOf } from '../../../shell/reason'
import { ExternalLink } from '../../../shell/ExternalLink'
import sessions from '../../Sessions/Sessions.module.css'
import { Review } from '../Review'
import { ReviewTag } from '../SkillRow'
import page from '../Skills.module.css'
import { count } from '../words'
import { Ratings } from './Ratings'

/** One skill of a collection that was fetched, to read before it is installed. */
export function StagedSkillView({ staged, skill, onReviewed, children }: {
  staged: Staged
  skill: StagedSkill
  onReviewed(id: string): Promise<void>
  /** More buttons beside MARK REVIEWED. */
  children?: React.ReactNode
}) {
  const [detail, setDetail] = useState<SkillDetail | null>(null)
  const [problem, setProblem] = useState('')
  const name = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    let current = true
    window.operator.skills.openDetail(staged.id, skill.id).then((next) => { if (current) setDetail(next) }, (error) => { if (current) setProblem(reasonOf(error)) })
    return () => { current = false }
  }, [staged.id, skill.id])
  useEffect(() => { name.current?.focus({ preventScroll: true }) }, [])
  return (
    <article className={page.page} aria-labelledby="staged-name">
      <header>
        <h2 ref={name} id="staged-name" tabIndex={-1}>{skill.name}</h2>
        <ReviewTag review={skill.reviewed ? 'reviewed' : 'never'} />
      </header>
      <p className={page.lead}>{skill.description || 'It doesn’t say what it is for.'}</p>
      <p className={sessions.dim}>
        {count(skill.files, 'file')}, about {formatTokens(skill.estimatedTokens)} tokens when it loads.
        {skill.links?.folder && <> <ExternalLink href={skill.links.folder}>See it on {new URL(skill.links.folder).hostname}</ExternalLink></>}
      </p>
      {problem && <p role="alert" className={sessions.problem}>ERROR: {problem}</p>}
      <Ratings ratings={skill.ratings} />
      {!detail && !problem && <p className={sessions.dim}>Reading the skill…</p>}
      {detail && <Review detail={detail} />}
      <section id="skill-review" aria-live="polite">
        {!skill.hash ? <p>It has more than 200 files or 5 MB, so Operator can’t tell whether what is installed is what you read here. It doesn’t install this one.</p>
          : skill.reviewed ? <p>You reviewed this version.</p>
            : detail && <button className={sessions.button} onClick={() => void onReviewed(skill.id).then(() => setProblem(''), (error) => setProblem(reasonOf(error)))}>MARK REVIEWED</button>}
        {' '}{children}
      </section>
    </article>
  )
}
