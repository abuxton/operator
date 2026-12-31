import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { presetOf, type Settings, type SettingsPatch } from '../../core/settings'
import { Boot } from '../ascii/Boot'
import { RainLayer } from '../rain/RainLayer'
import { LookProvider } from '../theme/LookProvider'
import { useReducedMotion } from '../theme/look'
import { NavigationContext, ReplayContext } from './navigation-context'
import { createSaver } from './saver'
import { ScreenBoundary } from './ScreenBoundary'
import { SCREENS, type ScreenId } from './screens'
import { SettingsContext } from './settings-context'
import styles from './Shell.module.css'
import { Sidebar } from './Sidebar'
import { TitleBar } from './TitleBar'

const BOOTED = 'operator-booted'

export function App({ initialSettings, platform, version }: { initialSettings: Settings; platform: string; version: string }) {
  const [current, setCurrent] = useState<ScreenId>('rain')
  const [settings, setSettings] = useState(initialSettings)
  const still = useReducedMotion()
  // Reloading the page isn't a new launch.
  const [booting, setBooting] = useState(!still && !sessionStorage.getItem(BOOTED))
  const [save] = useState(() => createSaver<SettingsPatch>((patch) => window.operator.settings.set(patch)))

  const update = useCallback(async (patch: SettingsPatch) => {
    // Shown at once and saved behind it, so colours and sliders follow the pointer.
    setSettings((now) => ({ ...now, ...patch }))
    try {
      await save(patch)
    } catch (error) {
      setSettings(await window.operator.settings.get())
      throw error
    }
  }, [save])
  const access = useMemo(() => ({ settings, update }), [settings, update])

  const endBoot = useCallback(() => {
    sessionStorage.setItem(BOOTED, 'yes')
    setBooting(false)
  }, [])
  const replay = useCallback(() => {
    setCurrent('rain')
    setBooting(true)
  }, [])

  useLayoutEffect(() => {
    document.documentElement.dataset.density = settings.density
    document.documentElement.style.setProperty('--op-scale', String(settings.scale))
  }, [settings.density, settings.scale])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const command = platform === 'darwin' ? event.metaKey : event.ctrlKey
      if (!command || event.altKey || event.shiftKey) return
      // The physical key, because some layouts need Shift to type a digit.
      const screen = SCREENS[Number(/^Digit(\d)$/.exec(event.code)?.[1]) - 1]
      if (!screen) return
      event.preventDefault()
      setCurrent(screen.id)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [platform])

  const { label, component: Screen } = SCREENS.find(({ id }) => id === current)!

  return (
    <SettingsContext.Provider value={access}>
      <LookProvider settings={settings}>
        <div className={styles.shell}>
          <TitleBar platform={platform} />
          <Sidebar current={current} onSelect={setCurrent} />
          <main className={styles.content}>
            <NavigationContext.Provider value={setCurrent}>
              <ReplayContext.Provider value={replay}>
                {!booting && (
                  <RainLayer key={current}>
                    <ScreenBoundary label={label}>
                      <Suspense fallback={null}><Screen /></Suspense>
                    </ScreenBoundary>
                  </RainLayer>
                )}
              </ReplayContext.Provider>
            </NavigationContext.Provider>
          </main>
        </div>
        {booting && !still && <Boot onDone={endBoot} lines={[
          `OPERATOR ${version}`,
          '',
          `colours ........ ${presetOf(settings) ?? 'your own'}`,
          `screens ........ ${SCREENS.length}`,
          'agents ......... none yet',
          'opening the rain',
        ]} />}
      </LookProvider>
    </SettingsContext.Provider>
  )
}
