import { useMemo, useState } from 'react'
import type { Session } from '../../core/merge'
import { countOnce, localDay, type Counted } from '../../core/stats'
import { useSettings } from '../shell/settings-context'
import { useHistory } from '../shell/useHistory'
import { useNow } from '../shell/useNow'
import { agentLooks, haveAnswered, startAgentOf, usePlugins } from '../shell/usePlugins'
import { useSessions } from '../shell/useSessions'

/** An empty string means any. */
export interface AgentFilter { agent: string; platform: string }

const NONE: Session[] = []

/** Every session there is or was, for the screens that count them, and the filter that narrows them. */
export function useCounted() {
  const onDisk = useSessions()
  const history = useHistory()
  const plugins = usePlugins()?.plugins
  const { settings } = useSettings()
  const today = localDay(useNow())
  // Until the person changes it, the one from Settings.
  const [changed, setFilter] = useState<AgentFilter | null>(null)
  const startAgent = startAgentOf(settings, plugins)
  const filter = useMemo(() => changed ?? { agent: startAgent, platform: '' }, [changed, startAgent])

  const all = useMemo(() => countOnce(onDisk ?? NONE, history?.sessions ?? []), [onDisk, history])
  const counted = useMemo((): Counted[] => all.filter(({ agent, platforms }) =>
    (!filter.agent || agent === filter.agent) && (!filter.platform || platforms.includes(filter.platform))), [all, filter])
  const agents = useMemo(() => agentLooks(plugins, settings), [plugins, settings])
  const ready = plugins !== undefined && onDisk !== null && history !== null && (all.length > 0 || haveAnswered(plugins))

  return { ready, plugins: plugins ?? [], agents, onDisk: onDisk ?? NONE, history, any: all.length > 0, counted, filter, setFilter, today }
}
