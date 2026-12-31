import { useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { SessionLink } from '../../../core/api'
import { formatTokens } from '../../../core/format'
import { RAIN_LAYOUTS, type RainLayout } from '../../../core/rain-startup'
import { MAIN_SCREEN } from '../../../core/rain-walls'
import { sessionLink, toGroups, workloadSummary } from '../../../core/workload'
import { Solid } from '../../ascii/Ascii'
import type { StreamTarget } from '../../rain/engine'
import { RainWall, type PickedStream } from '../../rain/RainWall'
import { sectionTargets, useStreamTargets } from '../../rain/targets'
import { useLetGo } from '../../rain/useLetGo'
import { useStartup } from '../../rain/useStartup'
import { IntroContext, NavigationContext } from '../../shell/navigation-context'
import { useSettings } from '../../shell/settings-context'
import { useNow } from '../../shell/useNow'
import { agentLooks, haveAnswered, usePlugins, type Plugins } from '../../shell/usePlugins'
import { useSessions } from '../../shell/useSessions'
import { isOn, useWalls } from '../../shell/useWalls'
import { PluginReasons } from '../PluginReasons'
import { Decoded } from './Decoded'
import styles from './Rain.module.css'

const WAITING = sectionTargets({ rain: 'Sessions' })

/** The home screen: every session at work or lately so, as rain. */
export default function Rain() {
  const goTo = useContext(NavigationContext)
  const intro = useContext(IntroContext)
  const { settings, update } = useSettings()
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
  const ready = plugins !== undefined && sessions !== null && walls !== null && (sessions.length > 0 || haveAnswered(plugins))
  const open = useCallback((link: SessionLink) => goTo('sessions', link), [goTo])

  const targets = useMemo((): StreamTarget[] => (groups.length ? groups.flatMap((group) => group.streams.map((stream) => ({
    id: `${group.key} ${stream.id}`, label: stream.label, weight: stream.brightness, speed: stream.speed,
    accent: agents.get(group.agent)?.color, glyphs: agents.get(group.agent)?.glyphs,
    activate: () => open(sessionLink(group, stream)),
  }))) : WAITING), [groups, agents, open])
  useStreamTargets(targets, { ready, strip: false })

  // An idle change of layout isn't worth a message if it can't be saved. The choice still holds until Operator closes.
  const remember = useCallback((layout: RainLayout) => { void update({ rainLayout: layout }).catch(console.error) }, [update])
  const startup = useStartup({ playing: intro.playing, ready, held: groups.some(({ key }) => key === picked?.key), onDone: (layout) => { remember(layout); intro.end() } })
  const layout = startup.layout ?? settings.rainLayout
  const choose = (next: RainLayout) => {
    if (startup.layout) startup.skip(next)
    else remember(next)
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setPicked(null)
      startup.skip()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const { running, tokensToday, covers } = workloadSummary(sessions ?? [], now)
  const partly = all.some(({ agent }) => !covers.includes(agent))
  const group = picked && groups.find(({ key }) => key === picked.key)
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

      {ready && !all.length ? <Quiet plugins={plugins} any={sessions.length > 0} hours={settings.rainHours} /> : (
        <div ref={body} className={styles.body}
          onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setPicked(null) }}>
          <div className={styles.stage}>
            <RainWall groups={groups} agents={agents} layout={layout} picked={picked} onPick={setPicked} onOpen={open} onHidden={setHidden} />
          </div>
          <Decoded group={group ?? undefined} session={session ?? undefined} agent={group ? agents.get(group.agent) : undefined} plugins={plugins}
            picked={picked} onOpen={open} settling={startup.layout === 'downpour' && !settings.keepDownpour} />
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
      {any ? <p>Older sessions are in the list.</p> : <><p>None were found on this computer. Here is what each plugin said:</p><PluginReasons plugins={plugins} /></>}
      <button className={styles.button} onClick={() => goTo(any ? 'sessions' : 'plugins')}>{any ? 'OPEN SESSIONS' : 'OPEN PLUGINS'}</button>
    </section>
  )
}
