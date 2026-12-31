import { useEffect, useRef, useState } from 'react'
import { Banner, Solid } from './Ascii'
import styles from './Ascii.module.css'

const LINE_MS = 210
/** The start-up never lasts longer than this. */
const LIMIT_MS = 2000
const MODIFIERS = ['Shift', 'Control', 'Alt', 'Meta']

/** The start-up. It ends by itself, or at any key or click. `lines` appear one by one. */
export function Boot({ lines, onDone }: { lines: string[]; onDone(): void }) {
  const [shown, setShown] = useState(1)
  const done = useRef(onDone)
  done.current = onDone
  const length = Math.min(LIMIT_MS, LINE_MS * (lines.length + 1))

  useEffect(() => {
    const typing = setInterval(() => setShown((count) => count + 1), LINE_MS)
    const end = setTimeout(() => done.current(), length)
    const onKeyDown = (event: KeyboardEvent) => {
      // Cmd or Ctrl with a number still opens that screen.
      if (!MODIFIERS.includes(event.key)) done.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      clearInterval(typing)
      clearTimeout(end)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [length])

  return (
    <div className={styles.boot} onClick={onDone} role="status" aria-label="Operator is starting">
      <div aria-hidden="true">
        <Solid name="phone" columns={46} rows={20} />
        <Banner text="OPERATOR" />
        <pre className={styles.log}>{lines.slice(0, shown).join('\n')} █</pre>
      </div>
    </div>
  )
}
