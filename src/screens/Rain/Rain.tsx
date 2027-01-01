import { useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { SessionLink } from '../../../core/api'
import { formatTokens } from '../../../core/format'
import { RAIN_LAYOUTS } from '../../../core/rain-layout'
import { MAIN_SCREEN } from '../../../core/rain-walls'
import { sessionLink, toGroups, workloadSummary } from '../../../core/workload'
import { Solid } from '../../ascii/Ascii'
import type { StreamTarget } from '../../rain/engine'
import { RainWall, type PickedStream } from '../../rain/RainWall'
import { RainAgainContext, sectionTargets, useStreamTargets } from '../../rain/targets'
import { useLetGo } from '../../rain/useLetGo'
import { useRainLayout } from '../../rain/useRainLayout'
import { NavigationContext, RainLayoutContext } from '../../shell/navigation-context'
import { useSettings } from '../../shell/settings-context'
import { useNow } from '../../shell/useNow'
import { agentLooks, haveAnswered, usePlugins, type Plugins } from '../../shell/usePlugins'
import { useSessions } from '../../shell/useSessions'
import { isOn, useWalls } from '../../shell/useWalls'
import { PluginReasons } from '../PluginReasons'
import { Decoded } from './Decoded'
import { Key } from './Key'
import styles from './Rain.module.css'

const WAITING = sectionTargets({ rain: 'Sessions' })

/** The home screen: every session at work or lately so, as rain. */
export default function Rain() {
  const goTo = useContext(NavigationContext)
  const { settings } = useSettings()
  const sessions = useSessions()
  const plugins = usePlugins()?.plugins
  const walls = useWalls()
  const now = useNow()
  const [picked, setPicked] = useState<PickedStream | null>(null)
  const body = useLetGo<HTMLDivElement>(() => setPicked(null))
  const [hidden, setHidden] = useState(0)

  const agents = useMemo(() => agentLooks(plugins, settings), [plugins, settings])
  const all = useMemo(() => toGroups(sessions ?? [], now, { windowHours: settings.rainHours }), [sessions, now, settings.rainHours])
  const groups = useMemo(() => (walls?.open.length ? all.filter(({ key }) => isOn(walls, MAIN_SCREEN, key)) : all), [all, walls])
  const rainAgain = useContext(RainAgainContext)
  const [refreshing, setRefreshing] = useState(false)
  /** How often the rain was started again. */
  const [round, setRound] = useState(0)
  const [explained, setExplained] = useState(false)
  const refresh = () => {
    if (refreshing) return
    setRefreshing(true)
    setPicked(null)
    rainAgain()
    window.operator.sessions.refresh().catch(console.error).finally(() => {
      setRefreshing(false)
      setRound((last) => last + 1)
    })
  }

  const known = plugins !== undefined && sessions !== null && walls !== null && (sessions.length > 0 || haveAnswered(plugins))
  const ready = known && !refreshing
  const open = useCallback((link: SessionLink) => goTo('sessions', link), [goTo])

  const targets = useMemo((): StreamTarget[] => (groups.length ? groups.flatMap((group) => group.streams.map((stream) => ({
    id: `${group.key} ${stream.id}`, label: stream.label, weight: stream.brightness, speed: stream.speed,
    accent: agents.get(group.agent)?.color, glyphs: agents.get(group.agent)?.glyphs,
    activate: () => open(sessionLink(group, stream)),
  }))) : WAITING), [groups, agents, open])
  useStreamTargets(targets, { ready, strip: false })

  const [chosen, choose] = useContext(RainLayoutContext)
  const group = picked && groups.find(({ key }) => key === picked.key)
  const layout = useRainLayout(chosen, choose, !ready || !!group)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (explained) return setExplained(false)
      setPicked(null)
      if (layout === 'monitors') choose('downpour')
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const { running, tokensToday, covers } = workloadSummary(sessions ?? [], now)
  const partly = all.some(({ agent }) => !covers.includes(agent))
  const session = group && sessions?.find(({ key }) => key === group.key)
  const { screens = 1, spare = false, open: openWalls = [] } = walls ?? {}

  return (
    <div id="rain" className={styles.rain}>
      <header className={styles.top}>
        <h1>RAIN</h1>
        <p>
          <b>{running} RUNNING</b>
          {tokensToday !== null && <> · {formatTokens(tokensToday)} TOKENS TODAY{partly && ` (${covers.map((id) => agents.get(id)?.name ?? id).join(', ')})`}</>}
          {openWalls.length > 0 && <> · {groups.length} ON THIS SCREEN</>}
          {hidden > 0 && <> · <button className={styles.more} onClick={() => goTo('sessions')}>+{hidden} MORE</button></>}
        </p>
        <div className={styles.controls}>
          <button className={styles.button} aria-expanded={explained} aria-controls="marks" onClick={() => setExplained(!explained)}>MARKS</button>
          <button className={styles.button} onClick={refresh}>REFRESH</button>
          {screens > 1 && (
            <button className={styles.button} onClick={() => void window.operator.walls.setEnabled(spare).catch(console.error)}>
              {spare ? 'USE ALL SCREENS' : 'USE ONE SCREEN'}
            </button>
          )}
          <div className={styles.choice} role="group" aria-label="Layout">
            {RAIN_LAYOUTS.map((each) => (
              <button key={each} className={styles.button} aria-pressed={layout === each} onClick={() => choose(each)}>{each.toUpperCase()}</button>
            ))}
          </div>
        </div>
      </header>
      {explained && <Key agents={[...agents.values()]} />}

      {known && !all.length ? (
        <div className={styles.empty}>
          <div className={styles.behind} aria-hidden="true">
            <RainWall groups={all} agents={agents} layout={layout} picked={null} onPick={setPicked} onOpen={open} onExpand={() => {}} />
          </div>
          <Quiet plugins={plugins} any={sessions.length > 0} hours={settings.rainHours} />
        </div>
      ) : (
        <div ref={body} className={styles.body}
          onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setPicked(null) }}>
          <div className={styles.stage}>
            <RainWall key={round} groups={groups} agents={agents} layout={layout} picked={picked} onPick={setPicked} onOpen={open}
              onExpand={() => choose('monitors')} onHidden={setHidden} />
          </div>
          <Decoded group={group ?? undefined} session={session ?? undefined} agent={group ? agents.get(group.agent) : undefined} plugins={plugins}
            picked={picked} onOpen={open} layout={layout} />
        </div>
      )}
    </div>
  )
}

function Quiet({ plugins, any, hours }: { plugins: Plugins; any: boolean; hours: number }) {
  const goTo = useContext(NavigationContext)
  return (
    <section className={styles.quiet}>
      <Solid name="mast" />
      <h2>{any ? `All quiet for ${hours < 48 ? `${hours} hours` : `${hours / 24} days`}` : 'Listening for sessions'}</h2>
      {any ? <p>Older sessions are in the list.</p> : <><p>None were found on this computer. Here is why:</p><PluginReasons plugins={plugins} /></>}
      <button className={styles.button} onClick={() => goTo(any ? 'sessions' : 'plugins')}>{any ? 'OPEN SESSIONS' : 'OPEN PLUGINS'}</button>
    </section>
  )
}
