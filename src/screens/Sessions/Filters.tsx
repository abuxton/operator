import { useState } from 'react'
import type { PluginList } from '../../../core/plugins'
import type { SessionFilter } from '../../../core/session-filter'
import { choicesOf } from '../../shell/usePlugins'
import styles from './Sessions.module.css'

const STATUSES = [['running', 'Running'], ['idle', 'Idle'], ['ended', 'Ended'], ['unknown', 'Unknown']]
const KINDS = [['coding', 'Coding'], ['research', 'Research'], ['review', 'Review'], ['chat', 'Chat']]

const TAGS_AT_FIRST = 12

export function Filters({ filter, plugins, tags, archived, onChange }: {
  filter: SessionFilter
  plugins: PluginList['plugins']
  /** Every tag in use, the most used first. */
  tags: string[]
  /** How many archived sessions match, or null if there are none at all. */
  archived: number | null
  onChange(filter: SessionFilter): void
}) {
  const { agents, platforms } = choicesOf(plugins)
  const named = (list: typeof plugins) => list.map(({ id, name }) => [id, name])

  const choice = (field: Exclude<keyof SessionFilter, 'text' | 'tags' | 'skill' | 'archived'>, label: string, options: string[][]) => (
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
        <input type="search" value={filter.text} placeholder="title, prompt, folder, tag"
          onChange={(event) => onChange({ ...filter, text: event.target.value })} />
      </label>
      {(agents.length > 1 || filter.agent) && choice('agent', 'Agent', named(agents))}
      {(platforms.length > 1 || filter.platform) && choice('platform', 'Platform', named(platforms))}
      {choice('status', 'Status', STATUSES)}
      {choice('kind', 'Kind', KINDS)}
      {(archived !== null || filter.archived) && (
        <button className={styles.archived} aria-pressed={filter.archived} onClick={() => onChange({ ...filter, archived: !filter.archived })}>ARCHIVED ({archived ?? 0})</button>
      )}
      {filter.skill && (
        <div className={styles.tagFilter}>
          <button className={styles.mine} aria-pressed onClick={() => onChange({ ...filter, skill: null })}>USED THE SKILL {filter.skill.name} <span aria-hidden="true">✕</span></button>
        </div>
      )}
      <TagFilter tags={tags} chosen={filter.tags} onChange={(chosen) => onChange({ ...filter, tags: chosen })} />
    </div>
  )
}

/** Chooses tags. A session with any of them is shown. */
function TagFilter({ tags, chosen, onChange }: { tags: string[]; chosen: string[]; onChange(chosen: string[]): void }) {
  const [all, setAll] = useState(false)
  const same = (a: string) => (b: string) => a.toLowerCase() === b.toLowerCase()
  const isChosen = (tag: string) => chosen.some(same(tag))
  // A chosen tag stays, so it can be let go, even when it is far down the list or no session has it any more.
  const known = [...tags, ...chosen.filter((tag) => !tags.some(same(tag)))]
  const shown = known.filter((tag, index) => all || index < TAGS_AT_FIRST || isChosen(tag))
  if (!known.length) return null
  return (
    <div className={styles.tagFilter} role="group" aria-label="Your tags">
      {shown.map((tag) => (
        <button key={tag.toLowerCase()} className={styles.mine} aria-pressed={isChosen(tag)}
          onClick={() => onChange(isChosen(tag) ? chosen.filter((each) => !same(tag)(each)) : [...chosen, tag])}>#{tag}</button>
      ))}
      {shown.length < known.length && <button className={styles.more} onClick={() => setAll(true)}>ALL {known.length} TAGS</button>}
    </div>
  )
}
