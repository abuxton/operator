import { useState } from 'react'
import type { Session } from '../../../../core/merge'
import { reasonOf } from '../../../shell/reason'

/** Archives a session in Operator, or brings it back, and says why if it can't. */
export function useArchive({ key, archived }: Pick<Session, 'key' | 'archived'>) {
  const [problem, setProblem] = useState<string>()
  const toggle = () => void window.operator.sessions.setArchived(key, !archived).then(
    (result) => setProblem(result.ok ? undefined : result.error),
    (error) => setProblem(reasonOf(error)),
  )
  return { problem, toggle }
}
