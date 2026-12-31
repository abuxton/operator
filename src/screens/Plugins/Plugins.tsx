import { useMemo, useState } from 'react'
import type { PluginList } from '../../../core/plugins'
import { colorOfAgent } from '../../../core/settings'
import { ScreenHeader } from '../../ascii/Ascii'
import { sectionTargets, useStreamTargets } from '../../rain/targets'
import { useSettings } from '../../shell/settings-context'
import { usePlugins } from '../../shell/usePlugins'
import screen from '../Screen.module.css'
import { PackageNotes } from './PackageNotes'
import { PlatformRow } from './PlatformRow'
import styles from './Plugins.module.css'
import { Switch } from './Switch'

type Plugin = PluginList['plugins'][number]
export type Act = (action: Promise<unknown>) => void

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`

const useSections = (names: string) => useMemo(() => {
  const sections = Object.fromEntries(JSON.parse(names) as [string, string][])
  return sectionTargets(Object.keys(sections).length ? sections : { none: 'No plugins' })
}, [names])

export default function Plugins() {
  const list = usePlugins()
  const { settings } = useSettings()
  const [problem, setProblem] = useState('')
  const plugins = list?.plugins ?? []
  const agents = plugins.filter(({ kind }) => kind === 'agent')

  // The list is new after every scan. The streams only change with the agents in it.
  const names = JSON.stringify(agents.map(({ id, name }) => [`agent-${id}`, name]))
  useStreamTargets(useSections(names), { ready: list !== null })

  const act: Act = (action) => void action.then(
    () => setProblem(''),
    (error: Error) => setProblem(error.message.replace(/^Error invoking remote method '[^']*': (Error: )?/, '')),
  )

  return (
    <div className={screen.screen}>
      <ScreenHeader label="PLUGINS" solid="plug">
        {count(agents.length, 'agent')} on {count(plugins.length - agents.length, 'platform')}.
        Switch off what you don't want to watch.
      </ScreenHeader>
      {problem && <p role="alert" className={styles.problem}>ERROR: {problem}</p>}

      {list && !agents.length && (
        <section id="none">
          <h2>Nothing is plugged in</h2>
          <p className={screen.dim}>To try Operator with invented sessions, start it with OPERATOR_DEMO=1.</p>
        </section>
      )}

      {agents.map((agent) => (
        <Agent key={agent.id} agent={agent} color={colorOfAgent(settings, agent.id)} act={act}
          platforms={plugins.filter(({ kind, agent: owner }) => kind === 'platform' && owner === agent.id)} />
      ))}

      {list && list.refused.length > 0 && (
        <section id="refused">
          <h2>Refused</h2>
          <p className={screen.dim}>These packages were found but not started.</p>
          <ul className={styles.refused}>
            {list.refused.map(({ folder, reason }) => <li key={folder}><b>{folder}</b>: {reason}</li>)}
          </ul>
        </section>
      )}
    </div>
  )
}

function Agent({ agent, platforms, color, act }: { agent: Plugin; platforms: Plugin[]; color: string; act: Act }) {
  const packages = [...new Map([agent, ...platforms].map((plugin) => [plugin.packageId, plugin])).values()]
  return (
    <section id={`agent-${agent.id}`} aria-labelledby={`name-${agent.id}`}>
      <div className={styles.agent}>
        <h2 id={`name-${agent.id}`}><b style={{ color }} aria-hidden="true">{agent.sigil}</b> {agent.name}</h2>
        <Switch label={agent.name} on={agent.enabled} onChange={(on) => act(window.operator.plugins.setEnabled(agent.id, on))} />
      </div>
      {platforms.map((platform) => <PlatformRow key={platform.id} platform={platform} agentOff={!agent.enabled} act={act} />)}
      {packages.map((plugin) => <PackageNotes key={plugin.packageId} plugin={plugin} />)}
    </section>
  )
}
