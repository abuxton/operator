import { choicesOf, type Plugins } from '../shell/usePlugins'
import type { AgentFilter } from './useCounted'

/** One agent or platform, or any. Shown only where there is a choice. */
export function AgentFilters({ filter, plugins, onChange }: { filter: AgentFilter; plugins: Plugins; onChange(filter: AgentFilter): void }) {
  const { agents, platforms } = choicesOf(plugins)
  const choice = (field: keyof AgentFilter, label: string, options: Plugins) => (options.length > 1 || filter[field]) && (
    <label>
      <span>{label}</span>
      <select value={filter[field]} onChange={(event) => onChange({ ...filter, [field]: event.target.value })}>
        <option value="">Any</option>
        {options.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  )
  return <>{choice('agent', 'Agent', agents)}{choice('platform', 'Platform', platforms)}</>
}
