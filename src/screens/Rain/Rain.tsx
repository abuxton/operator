import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { formatTokens } from '../../../core/format'
import { GLIDE_MS } from '../../../core/rain-settle'
import { MAIN_SCREEN } from '../../../core/rain-walls'
import { sessionLink, toGroups, workloadSummary } from '../../../core/workload'
import { Solid } from '../../ascii/Ascii'
import type { StreamTarget } from '../../rain/engine'
import { RainView } from '../../rain/RainView'
import { RainWall, type PickedStream } from '../../rain/RainWall'
import { RainAgainContext, sectionTargets, useStreamTargets } from '../../rain/targets'
import { useLetGo } from '../../rain/useLetGo'
import { useOneFall } from '../../rain/useOneFall'
import { useRainLayout } from '../../rain/useRainLayout'
import { HelpContext, NavigationContext, RainLayoutContext, RefreshContext, type ScreenLink } from '../../shell/navigation-context'
import { useSettings } from '../../shell/settings-context'
import { useKeys } from '../../shell/useKeys'
import { useNow } from '../../shell/useNow'
import { useAgentLooks, haveAnswered, usePlugins, type Plugins } from '../../shell/usePlugins'
import { useSessions } from '../../shell/useSessions'
import { isOn, useWalls } from '../../shell/useWalls'
import { SoundContext } from '../../sound/useSound'
import { useLook } from '../../theme/look'
import { PluginReasons } from '../PluginReasons'
import { Controls } from './Controls'
import { Decoded } from './Decoded'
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

  const agents = useAgentLooks(plugins)
  const all = useMemo(() => toGroups(sessions ?? [], now, { windowHours: settings.rainHours }), [sessions, now, settings.rainHours])
  const groups = useMemo(() => (walls?.open.length ? all.filter(({ key }) => isOn(walls, MAIN_SCREEN, key)) : all), [all, walls])
  const rainAgain = useContext(RainAgainContext)
  const [refreshing, setRefreshing] = useState(false)
  /** How often the rain was started again. */
  const [round, setRound] = useState(0)
  const help = useContext(HelpContext)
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

  const refreshNow = useRef(refresh)
  refreshNow.current = refresh
  const refreshAsked = useContext(RefreshContext)
  useEffect(() => { if (refreshAsked) refreshNow.current() }, [refreshAsked])

  const known = plugins !== undefined && sessions !== null && walls !== null && (sessions.length > 0 || haveAnswered(plugins))
  const ready = known && !refreshing
  const open = useCallback((link: ScreenLink) => goTo('skill' in link ? 'skills' : 'sessions', link), [goTo])

  const targets = useMemo((): StreamTarget[] => (groups.length ? groups.flatMap((group) => group.streams.map((stream) => ({
    id: `${group.key} ${stream.id}`, label: stream.label, weight: stream.brightness, speed: stream.speed,
    accent: agents.get(group.agent)?.color, glyphs: agents.get(group.agent)?.glyphs,
    activate: () => open(sessionLink(group, stream)),
  }))) : WAITING), [groups, agents, open])
  useStreamTargets(targets, { ready, strip: false })

  const { moving } = useLook()
  const [chosen, choose] = useContext(RainLayoutContext)
  const group = picked && groups.find(({ key }) => key === picked.key)
  const oneFall = useOneFall(ready && groups.length > 0, round)
  const layout = useRainLayout(chosen, choose, !ready || !!group, oneFall)

  const { play } = useContext(SoundContext)
  const glides = useRef({ moving, sessions: groups.length, from: layout })
  glides.current = { ...glides.current, moving, sessions: groups.length }
  useEffect(() => {
    const { moving, sessions, from } = glides.current
    glides.current.from = layout
    if (moving && sessions && from === 'downpour' && layout === 'monitors') play('settle', { sessions, durationMs: GLIDE_MS })
  }, [layout, play])

  useEffect(() => void window.operator.window.showing({ layout }).catch(console.error), [layout])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setPicked(null)
      // Where nothing moves, Monitors is where RAIN opens, so there is no step back.
      if (moving) choose(layout === 'monitors' ? 'downpour' : 'full')
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  useKeys({ layout: () => choose(layout === 'monitors' ? 'downpour' : 'monitors') })

  const { running, tokensToday, covers } = workloadSummary(sessions ?? [], now)
  const partly = all.some(({ agent }) => !covers.includes(agent))
  const session = group && sessions?.find(({ key }) => key === group.key)
  const { screens = 1, spare = false, open: openWalls = [] } = walls ?? {}

  return (
    <div id="rain" className={styles.rain}>
      <h1>RAIN</h1>
      {help.controls && (
        <Controls into={help.controls} layout={layout} full={moving} screens={screens > 1 ? !spare : undefined} onLayout={choose} onRefresh={refresh}
          onScreens={(all) => void window.operator.walls.setEnabled(all).catch(console.error)} />
      )}

      {known && !all.length ? (
        <div className={styles.empty}>
          <div className={styles.behind} aria-hidden="true">
            <RainWall groups={all} agents={agents} layout={layout === 'full' ? 'downpour' : layout} picked={null} onPick={setPicked} onOpen={open} onExpand={() => {}} />
          </div>
          <Quiet plugins={plugins} any={sessions.length > 0} hours={settings.rainHours} />
        </div>
      ) : (
        <div ref={body} className={styles.body}
          onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setPicked(null) }}>
          <div className={styles.stage}>
            <RainView key={round} groups={groups} agents={agents} view={layout} onView={choose} oneFall={oneFall} picked={picked} onPick={setPicked} onOpen={open} onHidden={setHidden} />
          </div>
          {layout !== 'full' && <Decoded group={group ?? undefined} session={session ?? undefined} agent={group ? agents.get(group.agent) : undefined} plugins={plugins}
            picked={picked} onOpen={open}>
            <b>{running} RUNNING</b>
            {tokensToday !== null && <> · {formatTokens(tokensToday)} TOKENS TODAY{partly && ` (${covers.map((id) => agents.get(id)?.name ?? id).join(', ')})`}</>}
            {openWalls.length > 0 && <> · {groups.length} ON THIS SCREEN</>}
            {hidden > 0 && <> · <button className={styles.more} onClick={() => goTo('sessions')}>+{hidden} MORE</button></>}
          </Decoded>}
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
