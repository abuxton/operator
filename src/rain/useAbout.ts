import { useCallback } from 'react'
import type { StreamGroup, WorkloadStream } from '../../core/workload'
import type { AgentLook } from '../shell/usePlugins'

/** The stream that names the session, wherever it stands among the others. */
export const mainOf = (streams: WorkloadStream[]) => streams.find(({ kind }) => kind === 'main') ?? streams[0]

/** What the rabbit that visits has to know of a session. */
export function useAbout(groups: StreamGroup[], agents: Map<string, AgentLook>) {
  return useCallback((key: string) => {
    const group = groups.find((each) => each.key === key)
    return group ? { title: mainOf(group.streams).label, color: agents.get(group.agent)?.color } : null
  }, [groups, agents])
}
