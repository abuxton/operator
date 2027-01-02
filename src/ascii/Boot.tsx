import { useContext, useEffect, useRef, useState } from 'react'
import { SoundContext } from '../sound/useSound'
import { Banner } from './Ascii'
import styles from './Ascii.module.css'
import { Switchboard } from './Switchboard'

const LINE_MS = 210
/** Long enough for every plug to go in. The start-up never lasts longer. */
const LENGTH_MS = 2000
const MODIFIERS = ['Shift', 'Control', 'Alt', 'Meta']

/** The start-up. It ends by itself, or at any key or click, which `onDone` is told. `lines` appear one by one, and each agent lights a lamp. */
export function Boot({ lines, agents, onDone }: { lines: string[]; agents: string[]; onDone(byItself: boolean): void }) {
  const [shown, setShown] = useState(1)
  const done = useRef(onDone)
  done.current = onDone
  const { play, stop } = useContext(SoundContext)

  useEffect(() => {
    let typing: ReturnType<typeof setInterval> | undefined
    let end: ReturnType<typeof setTimeout> | undefined
    let ended = false
    const start = () => {
      typing = setInterval(() => setShown((count) => count + 1), LINE_MS)
      end = setTimeout(() => {
        ended = true
        done.current(true)
      }, LENGTH_MS)
      play('boot')
    }
    // Once it is on screen. Opening the computer's audio can take a third of a second, in which nothing is drawn.
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(start) })
    const onKeyDown = (event: KeyboardEvent) => {
      // Cmd or Ctrl with a number still opens that screen.
      if (!MODIFIERS.includes(event.key)) done.current(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      cancelAnimationFrame(frame)
      clearInterval(typing)
      clearTimeout(end)
      window.removeEventListener('keydown', onKeyDown)
      // Its rumble rings on after the start-up, unless that was cut short.
      if (!ended) stop()
    }
  }, [play, stop])

  return (
    <div className={styles.boot} onClick={() => onDone(false)} role="status" aria-label="Operator is starting">
      <div aria-hidden="true">
        <Switchboard agents={agents} />
        <Banner text="OPERATOR" />
        <pre className={styles.log}>{lines.slice(0, shown).join('\n')} █</pre>
      </div>
    </div>
  )
}
