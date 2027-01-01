import { useEffect, useRef, useState } from 'react'
import type { StagedPackage } from '../../../../core/packages'
import { ExternalLink } from '../../../shell/ExternalLink'
import { reasonOf } from '../../../shell/reason'
import sessions from '../../Sessions/Sessions.module.css'
import install from '../install/Install.module.css'
import { Review } from '../Review'
import { ReviewTag } from '../SkillRow'
import page from '../Skills.module.css'
import { count, pageOf, refusalOf } from '../words'

/** One package from a source, to read before it is installed. */
export function StagedPackageView({ id, source, staged, agent, word, onReviewed }: {
  /** The source that is open. */
  id: string
  source: string
  staged: StagedPackage
  agent: string
  word: string
  onReviewed(): void
}) {
  const [problem, setProblem] = useState('')
  const name = useRef<HTMLHeadingElement>(null)
  useEffect(() => { name.current?.focus({ preventScroll: true }) }, [])
  const mark = () => void window.operator.packages.markReviewed(id, staged.name).then(onReviewed).then(() => setProblem(''), (error) => setProblem(reasonOf(error)))
  const refusal = refusalOf(staged, agent)
  const address = pageOf(source)
  return (
    <article className={page.page} aria-labelledby="staged-name">
      <header>
        <h2 ref={name} id="staged-name" tabIndex={-1}>{staged.name}</h2>
        {staged.version && <span>{staged.version}</span>}
        <ReviewTag review={staged.reviewed ? 'reviewed' : 'never'} />
      </header>
      <p className={page.lead}>{staged.description || 'It doesn’t say what it is for.'}</p>
      <p>Nobody rated this. From <b>{source}</b>.{address && <> <ExternalLink href={address}>Open it on {new URL(address).hostname}</ExternalLink></>}</p>
      {refusal && <p className={install.warning}>{refusal}</p>}
      {staged.live && <p className={install.warning}>{agent} goes on reading it from <code>{source}</code>. What changes in that folder counts at once, and nobody has to install it again.</p>}
      {staged.updatesItself && <p className={install.warning}>{agent} updates it by itself. Operator then marks it CHANGED SINCE REVIEW, but the new version is at work before you have read it.</p>}
      {staged.downloads && <p className={install.warning}>{staged.downloads} That isn’t among the files here.</p>}
      {problem && <p role="alert" className={sessions.problem}>ERROR: {problem}</p>}
      {staged.parts.length > 0 && (
        <section>
          <h3>What it adds</h3>
          <ul aria-label="What it adds">{staged.parts.map(({ kind, name: part, file }) => <li key={file + part}>{kind} <b>{part}</b></li>)}</ul>
        </section>
      )}
      <Review detail={staged} what={word} />
      <section id="skill-review" aria-live="polite">
        {staged.reviewed ? <p>You reviewed this version.</p>
          : staged.hash ? <button className={sessions.button} onClick={mark}>MARK REVIEWED</button>
            : <p>You see {count(staged.files.length, 'file')} here, and it may have more.</p>}
      </section>
    </article>
  )
}
