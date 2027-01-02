import { presetOf, type Settings } from '../../core/settings'
import { Boot } from '../ascii/Boot'
import { SCREENS } from './screens'
import { usePlugins } from './usePlugins'

/** The start-up, with what this copy of Operator has. */
export function StartUp({ settings, version, onDone }: { settings: Settings; version: string; onDone(byItself: boolean): void }) {
  const agents = usePlugins()?.plugins.filter(({ kind, enabled }) => kind === 'agent' && enabled).map(({ name }) => name) ?? []
  return (
    <Boot onDone={onDone} agents={agents} lines={[
      `OPERATOR ${version}`,
      '',
      `colours ........ ${presetOf(settings) ?? 'your own'}`,
      `screens ........ ${SCREENS.length}`,
      `agents ......... ${agents.join(', ') || 'none yet'}`,
      'opening the rain',
    ]} />
  )
}
