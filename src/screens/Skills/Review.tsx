import { useLayoutEffect, useState } from 'react'
import type { PackageFact } from '../../../core/packages'
import type { SkillDetail } from '../../../core/skills'
import { goToSection } from '../../rain/targets'
import sessions from '../Sessions/Sessions.module.css'
import styles from './Skills.module.css'
import { Source } from './Source'
import { count, FACTS, lineId, LINES_AT_FIRST, UNREAD } from './words'

/** What is worth reading in a skill or a package, and every file as plain source. The same before and after it is installed. */
export function Review({ detail, what = 'skill' }: { detail: { files: SkillDetail['files']; facts: PackageFact[] }; what?: string }) {
  const [open, setOpen] = useState(new Set([0]))
  const [whole, setWhole] = useState(new Set<number>())
  const [target, setTarget] = useState<{ id: string } | null>(null)
  useLayoutEffect(() => { if (target) goToSection(target.id) }, [target])
  const show = ({ file, line = 1 }: PackageFact) => {
    const index = detail.files.findIndex((each) => each.name === file)
    if (index < 0) return
    setOpen((now) => new Set(now).add(index))
    if (line > LINES_AT_FIRST) setWhole((now) => new Set(now).add(index))
    setTarget({ id: detail.files[index].text === null ? `skill-file-${index}` : lineId(index, line) })
  }
  return (
    <>
      <section id="skill-facts">
        <h3>Worth reading</h3>
        {detail.facts.length ? (
          <>
            <p className={sessions.dim}>Found by fixed rules. None of it means that the {what} is bad, and there can be more.</p>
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
    </>
  )
}
