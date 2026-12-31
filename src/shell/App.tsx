import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import type { Settings, SettingsPatch } from '../../core/settings'
import { ScreenBoundary } from './ScreenBoundary'
import { SCREENS, type ScreenId } from './screens'
import { SettingsContext } from './settings-context'
import styles from './Shell.module.css'
import { Sidebar } from './Sidebar'
import { TitleBar } from './TitleBar'

export function App({ initialSettings, platform }: { initialSettings: Settings; platform: string }) {
  const [current, setCurrent] = useState<ScreenId>('rain')
  const [settings, setSettings] = useState(initialSettings)

  const update = useCallback(async (patch: SettingsPatch) => {
    setSettings(await window.operator.settings.set(patch))
  }, [])
  const access = useMemo(() => ({ settings, update }), [settings, update])

  useLayoutEffect(() => {
    document.documentElement.dataset.density = settings.density
    document.documentElement.style.setProperty('--op-scale', String(settings.scale))
  }, [settings])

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
      <div className={styles.shell}>
        <TitleBar platform={platform} />
        <Sidebar current={current} onSelect={setCurrent} />
        <main className={styles.content} key={current}>
          <ScreenBoundary label={label}>
            <Suspense fallback={null}><Screen /></Suspense>
          </ScreenBoundary>
        </main>
      </div>
    </SettingsContext.Provider>
  )
}
