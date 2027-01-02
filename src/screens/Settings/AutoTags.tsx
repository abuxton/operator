import { useEffect, useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { withRule, type AutoTagRule } from '../../../core/auto-tags'
import { addTags } from '../../../core/session-meta'
import { reasonOf } from '../../shell/reason'
import styles from './Settings.module.css'

/** The folders of these rules that aren't there now. */
function useMissing(rules: AutoTagRule[]): string[] {
  const [missing, setMissing] = useState<string[]>([])
  useEffect(() => {
    let wanted = true
    window.operator.config.missingFolders().then((folders) => { if (wanted) setMissing(folders) }, console.error)
    return () => { wanted = false }
  }, [rules])
  return missing
}

/** The rules that tag sessions by the folder they ran in. */
export function AutoTags({ rules, locked, save }: { rules: AutoTagRule[]; locked: boolean; save(rules: AutoTagRule[]): void }) {
  const missing = useMissing(rules)
  const [folder, setFolder] = useState<string | null>(null)
  const [typed, setTyped] = useState('')
  const [problem, setProblem] = useState('')
  const start = useRef<HTMLButtonElement>(null)
  /** The keyboard goes back to the button it began with. */
  const done = () => {
    flushSync(() => { setFolder(null); setTyped(''); setProblem('') })
    start.current?.focus()
  }
  const choose = () => window.operator.config.chooseFolder().then((chosen) => {
    if (chosen) setFolder(chosen)
    setProblem('')
  }, (error) => setProblem(reasonOf(error)))
  const add = (event: FormEvent) => {
    event.preventDefault()
    try {
      const tags = addTags([], typed)
      if (!tags.length) throw new Error('type at least one tag.')
      save(withRule(rules, { folder: folder!, tags }))
      done()
    } catch (error) {
      setProblem(`Couldn't add that: ${(error as Error).message}`)
    }
  }

  return (
    <section id="folder-tags">
      <h2>Tags by folder</h2>
      <p className={styles.hint}>Every session that ran in one of these folders, or under it, gets its tags. They come and go with the rule, and your own tags stay as they are.</p>
      {problem && <p role="alert" className={styles.problem}>{problem}</p>}
      <fieldset className={styles.lock} disabled={locked}>
        {folder === null
          ? <button ref={start} className={styles.action} onClick={() => void choose()}>ADD A FOLDER</button>
          : (
            <form className={styles.field} onSubmit={add}>
              <code className={styles.path}>{folder}</code>
              <div className={styles.choices}>
                <input autoFocus aria-label={`Tags for ${folder}`} placeholder="tag, another tag" value={typed}
                  onChange={(event) => setTyped(event.target.value)} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); done() } }} />
                <button type="submit">ADD</button>
                <button type="button" onClick={done}>CANCEL</button>
              </div>
            </form>
          )}
        {rules.length > 0 && (
          <ul className={styles.rules} aria-label="Tags by folder">
            {rules.map((rule, index) => (
              <li key={index} className={styles.field}>
                <span className={styles.path}>
                  <code>{rule.folder}</code>{missing.includes(rule.folder) && <b className={styles.missing}> NOT FOUND</b>}
                  <span className={styles.tags}>{rule.tags.map((tag) => <span key={tag}>#{tag}</span>)}</span>
                </span>
                <div className={styles.choices}>
                  <button aria-label={`Remove the rule for ${rule.folder}`} onClick={() => save(rules.filter((each) => each !== rule))}>REMOVE</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </fieldset>
    </section>
  )
}
