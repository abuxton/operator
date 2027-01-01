import { useRef, useState, type FormEvent } from 'react'
import type { SessionMeta } from '../../../../core/merge'
import { addTags, LIMITS } from '../../../../core/session-meta'
import styles from '../Sessions.module.css'

/** What the person added to a session. */
export function TagsAndNotes({ meta: { tags, notes }, fixed, onTags, onNotes }: {
  meta: SessionMeta
  /** They can't be changed any more. */
  fixed: boolean
  onTags(tags: string[]): void
  onNotes(notes: string): void
}) {
  const [typed, setTyped] = useState('')
  const [problem, setProblem] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const add = (event: FormEvent) => {
    event.preventDefault()
    try {
      const next = addTags(tags, typed)
      if (next.length > tags.length) onTags(next)
      setTyped('')
      setProblem('')
    } catch (error) {
      setProblem(`Couldn't add that: ${(error as Error).message}`)
    }
  }
  const remove = (tag: string) => {
    onTags(tags.filter((each) => each !== tag))
    input.current?.focus()
  }
  return (
    <>
      <section id="session-tags">
        <h3>Your tags</h3>
        {tags.length > 0 && (
          <ul className={styles.chips} aria-label="Your tags">
            {tags.map((tag) => (
              <li key={tag}>
                <span className={styles.mine}>#{tag}</span>
                {!fixed && <button aria-label={`Remove the tag ${tag}`} onClick={() => remove(tag)}>×</button>}
              </li>
            ))}
          </ul>
        )}
        {!fixed && (
          <form className={styles.inputs} onSubmit={add}>
            <input ref={input} aria-label="Add a tag" placeholder="add a tag" value={typed} onChange={(event) => setTyped(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || !typed) return
                event.stopPropagation()
                setTyped('')
              }} />
            <button className={styles.button} type="submit">ADD</button>
          </form>
        )}
        {problem && <p role="alert" className={styles.problem}>{problem}</p>}
      </section>
      <section id="session-notes">
        <h3><label htmlFor="session-notes-text">Your notes</label></h3>
        <textarea id="session-notes-text" className={styles.notes} rows={3} value={notes} readOnly={fixed} maxLength={LIMITS.notes}
          placeholder="Saved as you type" onChange={(event) => onNotes(event.target.value)} />
      </section>
    </>
  )
}
