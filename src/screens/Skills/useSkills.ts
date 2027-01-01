import { useCallback, useEffect, useRef, useState } from 'react'
import type { SkillList } from '../../../core/skills'

/** Every agent's skills, or null until they are known. They are read again when `version` changes, and when the person comes back to the window, since they may have edited one. */
export function useSkills(version: string): { list: SkillList | null; error: string; reload(): Promise<void> } {
  const [list, setList] = useState<SkillList | null>(null)
  const [error, setError] = useState('')
  const latest = useRef(0)
  const reload = useCallback(async () => {
    const mine = ++latest.current
    try {
      const next = await window.operator.skills.list()
      // Answers can arrive out of order. Only the newest counts.
      if (mine !== latest.current) return
      setList((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next))
      setError('')
    } catch (reason) {
      if (mine === latest.current) setError((reason as Error).message)
    }
  }, [])
  useEffect(() => { void reload() }, [reload, version])
  useEffect(() => {
    const again = () => void reload()
    window.addEventListener('focus', again)
    return () => window.removeEventListener('focus', again)
  }, [reload])
  useEffect(() => () => { latest.current = -1 }, [])
  return { list, error, reload }
}
