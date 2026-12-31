import type { Plugins } from '../shell/usePlugins'

/** Why each platform has nothing to show. */
export const PluginReasons = ({ plugins }: { plugins: Plugins }) => (
  <ul>
    {plugins.filter(({ kind }) => kind === 'platform').map(({ id, name, state, reason }) => (
      <li key={id}><b>{name}</b>: {state === 'disabled' ? 'switched off' : reason ?? 'no sessions yet'}</li>
    ))}
  </ul>
)
