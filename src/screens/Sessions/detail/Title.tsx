import { useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { LIMITS } from '../../../../core/session-meta'
import styles from '../Sessions.module.css'

/** The session's name, and a way to give it another. */
export function Title({ shown, mine = '', original, fixed, onRename }: {
  shown: string
  /** The name the person gave it. */
  mine?: string
  original?: string
  /** It can't be renamed any more. */
  fixed: boolean
  onRename(title: string): void
}) {
  const [typed, setTyped] = useState<string | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const close = () => {
    flushSync(() => setTyped(null))
    button.current?.focus()
  }
  if (typed === null || fixed) {
    return (
      <div className={styles.name}>
        <h2>{shown}</h2>
        {!fixed && <button ref={button} className={styles.button} onClick={() => setTyped(mine || shown)}>RENAME</button>}
      </div>
    )
  }
  const save = (event: FormEvent) => {
    event.preventDefault()
    // Saving the name it already shows would only pin down the agent's own title.
    if (typed.trim() !== (mine || shown).trim()) onRename(typed)
    close()
  }
  return (
    <form className={styles.field} onSubmit={save} onKeyDown={(event) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      close()
    }}>
      <label htmlFor="session-name">Name</label>
      <div className={styles.inputs}>
        <input id="session-name" autoFocus value={typed} maxLength={LIMITS.title} placeholder={original}
          onFocus={(event) => event.target.select()} onChange={(event) => setTyped(event.target.value)} />
        <button className={styles.button} type="submit">SAVE</button>
        <button className={styles.button} type="button" onClick={close}>CANCEL</button>
      </div>
      <p className={styles.dim}>Leave it empty to go back to the original name. The agent's own files aren't changed.</p>
    </form>
  )
}
