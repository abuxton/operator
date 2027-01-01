import type { PluginList } from '../../../core/plugins'
import type { SessionFilter } from '../../../core/session-filter'
import { choicesOf } from '../../shell/usePlugins'
import styles from './Sessions.module.css'

const STATUSES = [['running', 'Running'], ['idle', 'Idle'], ['ended', 'Ended'], ['unknown', 'Unknown']]
const KINDS = [['coding', 'Coding'], ['research', 'Research'], ['review', 'Review'], ['chat', 'Chat']]

export function Filters({ filter, plugins, onChange }: {
  filter: SessionFilter
  plugins: PluginList['plugins']
  onChange(filter: SessionFilter): void
}) {
  const { agents, platforms } = choicesOf(plugins)
  const named = (list: typeof plugins) => list.map(({ id, name }) => [id, name])

  const choice = (field: Exclude<keyof SessionFilter, 'text'>, label: string, options: string[][]) => (
    <label key={field}>
      <span>{label}</span>
      <select value={filter[field]} onChange={(event) => onChange({ ...filter, [field]: event.target.value })}>
        <option value="">Any</option>
        {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
    </label>
  )
  return (
    <div className={styles.filters} role="search">
      <label className={styles.search}>
        <span>Search</span>
        <input type="search" value={filter.text} placeholder="title, prompt, folder, branch"
          onChange={(event) => onChange({ ...filter, text: event.target.value })} />
      </label>
      {(agents.length > 1 || filter.agent) && choice('agent', 'Agent', named(agents))}
      {(platforms.length > 1 || filter.platform) && choice('platform', 'Platform', named(platforms))}
      {choice('status', 'Status', STATUSES)}
      {choice('kind', 'Kind', KINDS)}
    </div>
  )
}
