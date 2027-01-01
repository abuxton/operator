import { useEffect, useMemo, useState } from 'react'
import type { PluginList } from '../../core/plugins'
import { colorOfAgent, type Settings } from '../../core/settings'
import { useLook } from '../theme/look'
import { useSettings } from './settings-context'

export type Plugins = PluginList['plugins']

/** Whether every platform has answered, or can't. */
export const haveAnswered = (plugins: Plugins): boolean => plugins.every(({ kind, state, lastScanAt, methods }) =>
  kind === 'agent' || (state !== 'starting' && (state !== 'ready' || Boolean(lastScanAt) || !methods.includes('scan'))))

/** The platforms that can have sessions, and their agents. One that is off or isn't on this computer is no choice. */
export function choicesOf(plugins: Plugins): { agents: Plugins; platforms: Plugins } {
  const platforms = plugins.filter(({ kind, state }) => kind === 'platform' && state !== 'disabled' && state !== 'unavailable')
  return { platforms, agents: plugins.filter(({ kind, id }) => kind === 'agent' && platforms.some(({ agent }) => agent === id)) }
}

/** The agent a screen starts with, or '' for every agent. */
export const startAgentOf = ({ startAgent }: Pick<Settings, 'startAgent'>, plugins: Plugins | undefined): string =>
  (plugins && choicesOf(plugins).agents.some(({ id }) => id === startAgent) ? startAgent : '')

export interface AgentLook { name: string; sigil: string; icon?: string; glyphs?: string; color: string; /** The same for words, which need more contrast than shapes. */ textColor: string }

/** How each agent is shown, by id. */
const agentLooks = (plugins: Plugins | undefined, settings: Settings, accessible: boolean): Map<string, AgentLook> =>
  new Map((plugins ?? []).filter(({ kind }) => kind === 'agent')
    .map(({ id, name, sigil, icon, glyphs }) => [id, {
      name, sigil: sigil ?? '?', icon: settings.agentIcons ? icon : undefined, glyphs,
      color: colorOfAgent(settings, id, accessible), textColor: colorOfAgent(settings, id, true),
    }]))

/** What each agent looks like with the person's settings, by its id. */
export function useAgentLooks(plugins: Plugins | undefined): Map<string, AgentLook> {
  const { settings } = useSettings()
  const { accessible } = useLook()
  return useMemo(() => agentLooks(plugins, settings, accessible), [plugins, settings, accessible])
}

/** The plugins as they are now, or null until they are known. */
export function usePlugins(): PluginList | null {
  const [plugins, setPlugins] = useState<PluginList | null>(null)
  useEffect(() => {
    let latest = 0
    let open = true
    const load = () => {
      const mine = ++latest
      // Answers can arrive out of order. Only the newest counts.
      void window.operator.plugins.list().then((list) => { if (open && mine === latest) setPlugins(list) }, console.error)
    }
    load()
    const stop = window.operator.on('plugins.changed', load)
    return () => { open = false; stop() }
  }, [])
  return plugins
}
