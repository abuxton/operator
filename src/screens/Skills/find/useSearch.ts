import { useCallback, useEffect, useRef, useState } from 'react'
import { searchWords, type FoundSkill } from '../../../../core/skills-search'
import { reasonOf } from '../../../shell/reason'

export interface Search {
  typed: string
  type(text: string): void
  /** What was asked last, and its answer. Null before the first search. */
  asked: { words: string; found: FoundSkill[] | null; problem?: string } | null
  /** Goes up with each search. */
  turn: number
  /** The search whose rain has fallen. */
  fallen: number
  setFallen(turn: number): void
  /** True when it asked. Without any words, and while an answer is awaited, it doesn't. */
  ask(): boolean
  /** The result that was opened last, to come back to. */
  opened: React.MutableRefObject<string>
}

/** One search at a time, kept only while SKILLS is open. */
export function useSearch(): Search {
  const [typed, type] = useState('')
  const [asked, setAsked] = useState<Search['asked']>(null)
  const [turn, setTurn] = useState(0)
  const [fallen, setFallen] = useState(0)
  const waiting = useRef(false)
  const opened = useRef('')
  const here = useRef(true)
  useEffect(() => { here.current = true; return () => { here.current = false } }, [])

  const ask = useCallback(() => {
    if (waiting.current) return false
    const words = searchWords(typed)
    opened.current = ''
    if (!words) {
      setAsked({ words, found: null, problem: 'Say what it should do.' })
      return false
    }
    waiting.current = true
    setTurn((now) => now + 1)
    setAsked({ words, found: null })
    const answer = (found: FoundSkill[] | null, problem?: string) => {
      waiting.current = false
      if (here.current) setAsked({ words, found, problem })
    }
    window.operator.skills.search(words).then((found) => answer(found), (error) => answer(null, reasonOf(error)))
    return true
  }, [typed])
  return { typed, type, asked, turn, fallen, setFallen, ask, opened }
}
