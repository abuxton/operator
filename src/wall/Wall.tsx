import { useEffect, useMemo, useState } from 'react'
import type { RainLayout } from '../../core/rain-layout'
import { textScale, type Settings } from '../../core/settings'
import { toGroups } from '../../core/workload'
import { RainWall, type PickedStream } from '../rain/RainWall'
import { useLetGo } from '../rain/useLetGo'
import { useRainLayout } from '../rain/useRainLayout'
import { SettingsContext, useSettings } from '../shell/settings-context'
import { useNow } from '../shell/useNow'
import { agentLooks, usePlugins } from '../shell/usePlugins'
import { useSessions } from '../shell/useSessions'
import { isOn, useWalls } from '../shell/useWalls'
import { useLook } from '../theme/look'
import { LookProvider } from '../theme/LookProvider'

/** A whole screen of rain, beside the main window. Its settings are the main window's. */
export function Wall({ id, initialSettings }: { id: string; initialSettings: Settings }) {
  const [settings, setSettings] = useState(initialSettings)
  useEffect(() => window.operator.on('settings.changed', () => { void window.operator.settings.get().then(setSettings, console.error) }), [])
  useEffect(() => {
    document.documentElement.style.setProperty('--op-scale', String(settings.scale))
    document.documentElement.style.setProperty('--op-text-scale', String(textScale(settings)))
  }, [settings])
  const access = useMemo(() => ({ settings, update: async () => {} }), [settings])
  return (
    <SettingsContext.Provider value={access}>
      <LookProvider settings={settings}><WallRain id={id} /></LookProvider>
    </SettingsContext.Provider>
  )
}

function WallRain({ id }: { id: string }) {
  const { settings } = useSettings()
  const sessions = useSessions()
  const plugins = usePlugins()?.plugins
  const walls = useWalls()
  const now = useNow()
  const [picked, setPicked] = useState<PickedStream | null>(null)
  const main = useLetGo<HTMLElement>(() => setPicked(null))
  const { moving } = useLook()

  const agents = useMemo(() => agentLooks(plugins, settings), [plugins, settings])
  const groups = useMemo(() => (walls ? toGroups(sessions ?? [], now, { windowHours: settings.rainHours }).filter(({ key }) => isOn(walls, id, key)) : []),
    [sessions, now, settings.rainHours, walls, id])
  const [chosen, choose] = useState<RainLayout | null>(null)
  const layout = useRainLayout(chosen, choose, !groups.length || groups.some(({ key }) => key === picked?.key))

  useEffect(() => {
    requestAnimationFrame(() => requestAnimationFrame(() => void window.operator.walls.ready(id)))
  }, [id])
  // From Monitors, Escape goes back to the rain first.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setPicked(null)
      if (layout === 'monitors' && moving) choose('downpour')
      else void window.operator.walls.close(id)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [id, layout, moving])

  return (
    <main ref={main} style={{ height: '100%' }} aria-label="Sessions on this screen">
      <RainWall groups={groups} agents={agents} layout={layout} picked={picked} onPick={setPicked} onExpand={() => choose('monitors')}
        onOpen={(link) => void window.operator.walls.openSession(link)} />
    </main>
  )
}
