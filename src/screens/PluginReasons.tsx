import { foundWords } from '../../core/support'
import { useOthers } from '../shell/useOthers'
import type { Plugins } from '../shell/usePlugins'
import { problemWords } from './problem-words'

/** Why each platform has nothing to show, and which agents here have no plugin. */
export function PluginReasons({ plugins }: { plugins: Plugins }) {
  const found = useOthers()?.filter((other) => other.found) ?? []
  return (
    <ul>
      {plugins.filter(({ kind }) => kind === 'platform').map((plugin) => (
        <li key={plugin.id}><b>{plugin.name}</b>: {plugin.state === 'disabled' ? 'switched off' : problemWords(plugin) ?? 'no sessions yet'}</li>
      ))}
      {found.map((other) => <li key={other.id}><b>{other.name}</b>: {foundWords(other)}</li>)}
    </ul>
  )
}
