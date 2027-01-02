import { useEffect, useMemo, useState } from 'react'
import type { RainView as View } from '../../core/rain-layout'
import { textScale, type Settings } from '../../core/settings'
import { toGroups } from '../../core/workload'
import { HelpPanel } from '../help/HelpPanel'
import { RainView } from '../rain/RainView'
import type { PickedStream } from '../rain/RainWall'
import { useLetGo } from '../rain/useLetGo'
import { useOneFall } from '../rain/useOneFall'
import { useRainLayout } from '../rain/useRainLayout'
import { SettingsContext, useSettings } from '../shell/settings-context'
import { useKeys } from '../shell/useKeys'
import { useNow } from '../shell/useNow'
import { useAgentLooks, usePlugins } from '../shell/usePlugins'
import { useSessions } from '../shell/useSessions'
import { isOn, useWalls } from '../shell/useWalls'
import { useLook } from '../theme/look'
import { LookProvider } from '../theme/LookProvider'
import styles from './Wall.module.css'

/** A whole screen of rain, beside the main window. Its settings are the main window's. */
export function Wall({ id, initialSettings, version }: { id: string; initialSettings: Settings; version: string }) {
  const [settings, setSettings] = useState(initialSettings)
  useEffect(() => window.operator.on('settings.changed', () => { void window.operator.settings.get().then(setSettings, console.error) }), [])
  useEffect(() => {
    document.documentElement.style.setProperty('--op-scale', String(settings.scale))
    document.documentElement.style.setProperty('--op-text-scale', String(textScale(settings)))
  }, [settings])
  const access = useMemo(() => ({ settings, update: async () => {} }), [settings])
  return (
    <SettingsContext.Provider value={access}>
      <LookProvider settings={settings}><WallRain id={id} version={version} /></LookProvider>
    </SettingsContext.Provider>
  )
}

function WallRain({ id, version }: { id: string; version: string }) {
  const { settings } = useSettings()
  const sessions = useSessions()
  const plugins = usePlugins()?.plugins
  const walls = useWalls()
  const now = useNow()
  const [picked, setPicked] = useState<PickedStream | null>(null)
  const main = useLetGo<HTMLElement>(() => setPicked(null))
  const { moving } = useLook()

  const agents = useAgentLooks(plugins)
  const groups = useMemo(() => (walls ? toGroups(sessions ?? [], now, { windowHours: settings.rainHours }).filter(({ key }) => isOn(walls, id, key)) : []),
    [sessions, now, settings.rainHours, walls, id])
  const [chosen, choose] = useState<View | null>(null)
  const oneFall = useOneFall(groups.length > 0)
  const layout = useRainLayout(chosen, choose, !groups.length || groups.some(({ key }) => key === picked?.key), oneFall)

  useEffect(() => {
    requestAnimationFrame(() => requestAnimationFrame(() => void window.operator.walls.ready(id)))
  }, [id])
  // Escape goes back up to the full page of rain first.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setPicked(null)
      if (moving && layout !== 'full') choose(layout === 'monitors' ? 'downpour' : 'full')
      else void window.operator.walls.close(id)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [id, layout, moving])

  const [helping, setHelping] = useState(false)
  useKeys({
    help: () => setHelping(!helping),
    layout: () => choose(layout === 'monitors' ? 'downpour' : 'monitors'),
  })

  return (
    <div className={styles.wall}>
      <main ref={main} aria-label="Sessions on this screen">
        <RainView groups={groups} agents={agents} view={layout} onView={choose} oneFall={oneFall} picked={picked} onPick={setPicked}
          onOpen={(link) => void window.operator.walls.openSession(link)} />
      </main>
      {helping && <HelpPanel place="wall" label="THIS SCREEN" version={version} onClose={() => setHelping(false)} />}
    </div>
  )
}
