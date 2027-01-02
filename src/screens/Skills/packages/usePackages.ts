import { useCallback, useEffect, useRef, useState } from 'react'
import type { Package, PackageAgent } from '../../../../core/packages'
import type { SkillList } from '../../../../core/skills'
import { reasonOf } from '../../../shell/reason'

const NONE: never[] = []

/** The agents that have packages, and those that are installed. They are read after the skills, whose places they are in, and when the person comes back to the window. */
export function usePackages(skills: SkillList | null): { agents: PackageAgent[]; packages: Package[]; error: string; reload(): Promise<void> } {
  const [found, setFound] = useState<{ agents: PackageAgent[]; packages: Package[] }>({ agents: NONE, packages: NONE })
  const [error, setError] = useState('')
  const latest = useRef(0)
  const reload = useCallback(async () => {
    const mine = ++latest.current
    try {
      const agents = await window.operator.packages.agents()
      const next = { agents, packages: agents.length ? await window.operator.packages.list() : NONE }
      if (mine !== latest.current) return
      setFound((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next))
      setError('')
    } catch (reason) {
      if (mine === latest.current) setError(reasonOf(reason))
    }
  }, [])
  const known = skills !== null
  useEffect(() => { if (skills) void reload() }, [reload, skills])
  useEffect(() => {
    if (!known) return
    const again = () => void reload()
    window.addEventListener('focus', again)
    return () => window.removeEventListener('focus', again)
  }, [reload, known])
  useEffect(() => () => { latest.current = -1 }, [])
  return { ...found, error, reload }
}
