import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { PluginList } from '../../../core/plugins'
import { colorOfAgent } from '../../../core/settings'
import { ScreenHeader } from '../../ascii/Ascii'
import { AgentMark } from '../../shell/AgentMark'
import { goToSection, sectionTargets, useStreamTargets } from '../../rain/targets'
import { SectionContext } from '../../shell/navigation-context'
import { reasonOf } from '../../shell/reason'
import { useSettings } from '../../shell/settings-context'
import { useOthers } from '../../shell/useOthers'
import { usePlugins } from '../../shell/usePlugins'
import { useLook } from '../../theme/look'
import screen from '../Screen.module.css'
import { PlatformRow } from './PlatformRow'
import { PluginPage } from './PluginPage'
import styles from './Plugins.module.css'
import { PAGE_TARGETS, type SectionId } from './sections'
import { SupportList } from './SupportList'
import { Switch } from './Switch'

type Plugin = PluginList['plugins'][number]
export type Act = (action: Promise<unknown>) => void
/** Opens an agent's page, at its top or at one part of it. */
export type OpenPage = (agentId: string, section?: SectionId) => void

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`

const useSections = (names: string) => useMemo(() => sectionTargets(Object.fromEntries(JSON.parse(names) as [string, string][])), [names])

export default function Plugins() {
  const list = usePlugins()
  const others = useOthers()
  const { settings } = useSettings()
  const { accessible } = useLook()
  const [problem, setProblem] = useState('')
  const plugins = list?.plugins ?? []
  const agents = plugins.filter(({ kind }) => kind === 'agent')

  // The list is new after every scan. The streams only change with the agents in it.
  const names = JSON.stringify([
    ...(agents.length ? agents.map(({ id, name }) => [`agent-${id}`, name]) : [['none', 'No plugins']]), ['others', 'Other agents'],
  ])
  const [page, setPage] = useState<{ id: string; section?: SectionId } | null>(null)
  const shown = agents.find(({ id }) => id === page?.id)
  const sections = useSections(names)
  useStreamTargets(shown ? PAGE_TARGETS : sections, { ready: list !== null })

  const root = useRef<HTMLDivElement>(null)
  const left = useRef<{ id: string; top: number } | null>(null)
  const scroller = () => root.current?.closest('[data-scroll]')
  const open: OpenPage = (id, section) => {
    left.current = { id, top: scroller()?.scrollTop ?? 0 }
    setPage({ id, section })
  }
  const asked = useContext(SectionContext)
  const known = list !== null
  // Help asked for an agent's page.
  useEffect(() => {
    if (!asked || !known) return
    left.current = { id: asked.id, top: 0 }
    setPage({ id: asked.id })
  }, [asked, known])
  const back = useCallback(() => setPage(null), [])
  // A page opens at its top or the part asked for, and the list comes back where it was.
  useLayoutEffect(() => {
    const element = scroller()
    if (!element) return
    if (page) {
      element.scrollTop = 0
      if (!page.section || !goToSection(page.section)) document.getElementById('plugin-name')?.focus({ preventScroll: true })
    } else if (left.current) {
      element.scrollTop = left.current.top
      document.getElementById(`open-${left.current.id}`)?.focus({ preventScroll: true })
    }
  }, [page])
  useEffect(() => {
    if (!page) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      back()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [page, back])

  const act: Act = (action) => void action.then(
    () => setProblem(''),
    (error) => setProblem(reasonOf(error)),
  )

  const platformsOf = (agentId: string) => plugins.filter(({ kind, agent }) => kind === 'platform' && agent === agentId)

  return (
    <div ref={root} className={screen.screen}>
      {problem && <p role="alert" className={styles.problem}>ERROR: {problem}</p>}
      {shown && <PluginPage icons={settings.agentIcons} key={shown.id} agent={shown} platforms={platformsOf(shown.id)} color={colorOfAgent(settings, shown.id, accessible)} act={act} onBack={back} />}

      {/* It stays while a page is open, so that what was typed in it does too. */}
      <div hidden={Boolean(shown)}>
        {!shown && (
          <ScreenHeader label="PLUGINS" solid="plug">
            {count(agents.length, 'agent')} on {count(plugins.length - agents.length, 'platform')}.
            Switch off what you don't want to watch. Choose a name for its settings and what it needs.
          </ScreenHeader>
        )}
        {list && !agents.length && (
          <section id="none">
            <h2>Nothing is plugged in</h2>
            <p className={screen.dim}>To try Operator with invented sessions, start it with OPERATOR_DEMO=1.</p>
          </section>
        )}

        {agents.map((agent) => (
          <Agent icons={settings.agentIcons} key={agent.id} agent={agent} color={colorOfAgent(settings, agent.id, accessible)} act={act} onOpen={open} platforms={platformsOf(agent.id)} />
        ))}

        {list && <SupportList others={others} plugins={plugins} act={act} />}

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
    </div>
  )
}

function Agent({ agent, icons, platforms, color, act, onOpen }: { agent: Plugin; icons: boolean; platforms: Plugin[]; color: string; act: Act; onOpen: OpenPage }) {
  return (
    <section id={`agent-${agent.id}`} aria-labelledby={`name-${agent.id}`}>
      <div className={styles.agent}>
        <h2 id={`name-${agent.id}`}>
          <button id={`open-${agent.id}`} className={styles.name} onClick={() => onOpen(agent.id)}><b style={{ color }} aria-hidden="true"><AgentMark sigil={agent.sigil} icon={icons ? agent.icon : undefined} /></b> {agent.name}</button>
        </h2>
        <button className={styles.action} aria-label={`DETAILS: ${agent.name}`} onClick={() => onOpen(agent.id)}>DETAILS</button>
        <Switch label={agent.name} on={agent.enabled} onChange={(on) => act(window.operator.plugins.setEnabled(agent.id, on))} />
      </div>
      {platforms.map((platform) => <PlatformRow key={platform.id} platform={platform} agent={agent} act={act} onOpen={onOpen} />)}
    </section>
  )
}
