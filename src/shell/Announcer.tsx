import { useEffect, useRef, useState } from 'react'
import { stateOf } from '../../core/marks'
import screen from '../screens/Screen.module.css'
import { useSessions } from './useSessions'
import { waitingWords } from './waiting-words'

/** Long enough to be read out. Emptied then, so that the same words can be said again. */
const SAID_FOR_MS = 5000

/** Says something to screen readers, and shows nothing. */
function Say({ words }: { words: { text: string } }) {
  const [said, setSaid] = useState('')
  useEffect(() => {
    setSaid(words.text)
    const end = setTimeout(() => setSaid(''), SAID_FOR_MS)
    return () => clearTimeout(end)
  }, [words])
  return <p className={screen.spoken} aria-live="polite">{said}</p>
}

/** Tells screen readers what others see happen: another screen opened, or a session began to wait. */
export function Announcer({ label }: { label: string }) {
  const sessions = useSessions()
  const known = useRef<ReadonlySet<string>>(new Set())
  const [waits, setWaits] = useState({ text: '' })
  useEffect(() => {
    if (!sessions) return
    const waiting = sessions.filter((session) => !session.stale && stateOf(session) === 'waiting')
    const text = waitingWords(waiting, known.current)
    known.current = new Set(waiting.map(({ key }) => key))
    if (text) setWaits({ text })
  }, [sessions])

  // The first screen is there from the start, so nothing opened.
  const last = useRef(label)
  const [opened, setOpened] = useState({ text: '' })
  useEffect(() => {
    if (last.current === label) return
    last.current = label
    setOpened({ text: `${label} opened.` })
  }, [label])

  return <><Say words={opened} /><Say words={waits} /></>
}
