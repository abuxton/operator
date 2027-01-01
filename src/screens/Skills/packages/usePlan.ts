import { useEffect, useState } from 'react'
import type { PackagePlan } from '../../../../core/packages'
import { reasonOf } from '../../../shell/reason'

/** The commands that a change runs, or null until they are known. */
export function usePlan(plan: PackagePlan | null, fail: (why: string) => void): string[] | null {
  const key = plan && JSON.stringify(plan)
  const [found, setFound] = useState<{ key: string; lines: string[] } | null>(null)
  useEffect(() => {
    if (!key) return
    let current = true
    window.operator.packages.plan(JSON.parse(key)).then((lines) => { if (current) setFound({ key, lines }) }, (error) => { if (current) fail(reasonOf(error)) })
    return () => { current = false }
  }, [key, fail])
  return found?.key === key ? found.lines : null
}
