import { useEffect, useMemo, useState } from 'react'
import type { Settings } from '../../core/settings'
import { toGroups } from '../../core/workload'
import { RainWall, type PickedStream } from '../rain/RainWall'
import { useLetGo } from '../rain/useLetGo'
import { useStartup } from '../rain/useStartup'
import { SettingsContext, useSettings } from '../shell/settings-context'
import { useNow } from '../shell/useNow'
import { agentLooks, usePlugins } from '../shell/usePlugins'
import { useSessions } from '../shell/useSessions'
import { isOn, useWalls } from '../shell/useWalls'
import { LookProvider } from '../theme/LookProvider'

/** A whole screen of rain, beside the main window. Its settings are the main window's. */
export function Wall({ id, initialSettings, intro }: { id: string; initialSettings: Settings; intro: boolean }) {
  const [settings, setSettings] = useState(initialSettings)
  useEffect(() => window.operator.on('settings.changed', () => { void window.operator.settings.get().then(setSettings, console.error) }), [])
  useEffect(() => { document.documentElement.style.setProperty('--op-scale', String(settings.scale)) }, [settings.scale])
  const access = useMemo(() => ({ settings, update: async () => {} }), [settings])
  return (
    <SettingsContext.Provider value={access}>
      <LookProvider settings={settings}><WallRain id={id} intro={intro} /></LookProvider>
    </SettingsContext.Provider>
  )
}

function WallRain({ id, intro }: { id: string; intro: boolean }) {
  const { settings } = useSettings()
  const sessions = useSessions()
  const plugins = usePlugins()?.plugins
  const walls = useWalls()
  const now = useNow()
  const [picked, setPicked] = useState<PickedStream | null>(null)
  const main = useLetGo<HTMLElement>(() => setPicked(null))
  const [playing, setPlaying] = useState(intro)

  const agents = useMemo(() => agentLooks(plugins, settings), [plugins, settings])
  const groups = useMemo(() => (walls ? toGroups(sessions ?? [], now, { windowHours: settings.rainHours }).filter(({ key }) => isOn(walls, id, key)) : []),
    [sessions, now, settings.rainHours, walls, id])
  const startup = useStartup({ playing, ready: sessions !== null && sessions.length > 0, held: groups.some(({ key }) => key === picked?.key), onDone: () => setPlaying(false) })
  // A layout chosen in the main window ends the start-up here too.
  const [layoutAtStart] = useState(settings.rainLayout)
  useEffect(() => { if (settings.rainLayout !== layoutAtStart) startup.skip(settings.rainLayout) }, [settings.rainLayout, layoutAtStart, startup])

  useEffect(() => {
    requestAnimationFrame(() => requestAnimationFrame(() => void window.operator.walls.ready(id)))
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') void window.operator.walls.close(id) }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [id])

  return (
    <main ref={main} style={{ height: '100%' }} aria-label="Sessions on this screen">
      <RainWall groups={groups} agents={agents} layout={startup.layout ?? settings.rainLayout} picked={picked} onPick={setPicked}
        onOpen={(link) => void window.operator.walls.openSession(link)} />
    </main>
  )
}
