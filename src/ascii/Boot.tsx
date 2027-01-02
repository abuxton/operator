import { useContext, useEffect, useRef, useState } from 'react'
import { SoundContext } from '../sound/useSound'
import { Banner } from './Ascii'
import styles from './Ascii.module.css'
import { Switchboard } from './Switchboard'

const LINE_MS = 210
/** Long enough for every plug to go in. The start-up never lasts longer. */
const LENGTH_MS = 2000
const MODIFIERS = ['Shift', 'Control', 'Alt', 'Meta']

/** The start-up. It ends by itself, or at any key or click. `lines` appear one by one, and each agent lights a lamp. */
export function Boot({ lines, agents, onDone }: { lines: string[]; agents: string[]; onDone(): void }) {
  const [shown, setShown] = useState(1)
  const done = useRef(onDone)
  done.current = onDone
  const { play, stop } = useContext(SoundContext)

  useEffect(() => {
    play('boot')
    const started = performance.now()
    // Its hum rings on after the start-up, unless that was cut short.
    return () => { if (performance.now() - started < LENGTH_MS) stop() }
  }, [play, stop])

  useEffect(() => {
    const typing = setInterval(() => setShown((count) => count + 1), LINE_MS)
    const end = setTimeout(() => done.current(), LENGTH_MS)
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
  }, [])

  return (
    <div className={styles.boot} onClick={onDone} role="status" aria-label="Operator is starting">
      <div aria-hidden="true">
        <Switchboard agents={agents} />
        <Banner text="OPERATOR" />
        <pre className={styles.log}>{lines.slice(0, shown).join('\n')} █</pre>
      </div>
    </div>
  )
}
