import { useState, type ReactNode } from 'react'
import styles from '../Sessions.module.css'

/** A list that shows its first `limit` items until asked for the rest. */
export function Folded<T>({ items, limit, children }: { items: T[]; limit: number; children(item: T, index: number): ReactNode }) {
  const [all, setAll] = useState(false)
  return (
    <>
      <ul>{(all ? items : items.slice(0, limit)).map(children)}</ul>
      {!all && items.length > limit && <button className={styles.button} onClick={() => setAll(true)}>SHOW ALL {items.length}</button>}
    </>
  )
}

const LONG = { characters: 600, lines: 10 }

/** Someone's own words, always as plain text. */
export function LongText({ text }: { text: string }) {
  const [all, setAll] = useState(false)
  const short = text.split('\n').slice(0, LONG.lines).join('\n').slice(0, LONG.characters)
  const folded = !all && short.length < text.length
  return (
    <>
      <p className={styles.prose}>{folded ? `${short}…` : text}</p>
      {folded && <button className={styles.button} onClick={() => setAll(true)}>SHOW THE WHOLE PROMPT</button>}
    </>
  )
}
