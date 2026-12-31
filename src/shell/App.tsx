import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import type { SessionLink } from '../../core/api'
import type { Settings, SettingsPatch } from '../../core/settings'
import { RainLayer } from '../rain/RainLayer'
import { LookProvider } from '../theme/LookProvider'
import { useReducedMotion } from '../theme/look'
import { IntroContext, LinkContext, NavigationContext, ReplayContext } from './navigation-context'
import { createSaver } from './saver'
import { ScreenBoundary } from './ScreenBoundary'
import { SCREENS, type ScreenId } from './screens'
import { SettingsContext } from './settings-context'
import styles from './Shell.module.css'
import { Sidebar } from './Sidebar'
import { StartUp } from './StartUp'
import { TitleBar } from './TitleBar'

const BOOTED = 'operator-booted'

export function App({ initialSettings, platform, version, intro }: {
  initialSettings: Settings
  platform: string
  version: string
  /** Whether the home screen opens with its start-up. */
  intro: boolean
}) {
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

  const [playing, setPlaying] = useState(intro)
  const endIntro = useCallback(() => {
    setPlaying(false)
    window.operator.rain.endStartup().catch(console.error)
  }, [])
  const introAccess = useMemo(() => ({ playing, end: endIntro }), [playing, endIntro])

  const [link, setLink] = useState<SessionLink | null>(null)
  const goTo = useCallback((screen: ScreenId, to?: SessionLink) => {
    // Going somewhere else ends the home screen's start-up.
    if (screen !== 'rain') endIntro()
    setLink(to ? { ...to } : null)
    setCurrent(screen)
  }, [endIntro])
  // A wall asked this window to open a session.
  useEffect(() => window.operator.on('link.changed', () => {
    window.operator.walls.takeLink().then((to) => { if (to) goTo('sessions', to) }, console.error)
  }), [goTo])

  const endBoot = useCallback(() => {
    sessionStorage.setItem(BOOTED, 'yes')
    setBooting(false)
  }, [])
  const replay = useCallback(() => {
    setCurrent('rain')
    setPlaying(true)
    setBooting(true)
  }, [])

  useLayoutEffect(() => {
    document.documentElement.dataset.density = settings.density
    document.documentElement.style.setProperty('--op-scale', String(settings.scale))
  }, [settings.density, settings.scale])

  // Two frames on, what was rendered is on screen.
  useEffect(() => {
    requestAnimationFrame(() => requestAnimationFrame(() => void window.operator.window.ready()))
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const command = platform === 'darwin' ? event.metaKey : event.ctrlKey
      if (!command || event.altKey || event.shiftKey) return
      // The physical key, because some layouts need Shift to type a digit.
      const screen = SCREENS[Number(/^Digit(\d)$/.exec(event.code)?.[1]) - 1]
      if (!screen) return
      event.preventDefault()
      goTo(screen.id)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [platform, goTo])

  const { label, component: Screen } = SCREENS.find(({ id }) => id === current)!

  return (
    <SettingsContext.Provider value={access}>
      <LookProvider settings={settings}>
        <div className={styles.shell}>
          <TitleBar platform={platform} />
          <Sidebar current={current} onSelect={goTo} />
          <main className={styles.content}>
            <NavigationContext.Provider value={goTo}>
              <ReplayContext.Provider value={replay}>
                <IntroContext.Provider value={introAccess}>
                  <LinkContext.Provider value={link}>
                    {!booting && (
                      <RainLayer key={current}>
                        <ScreenBoundary label={label}>
                          <Suspense fallback={null}><Screen /></Suspense>
                        </ScreenBoundary>
                      </RainLayer>
                    )}
                  </LinkContext.Provider>
                </IntroContext.Provider>
              </ReplayContext.Provider>
            </NavigationContext.Provider>
          </main>
        </div>
        {booting && !still && <StartUp settings={settings} version={version} onDone={endBoot} />}
      </LookProvider>
    </SettingsContext.Provider>
  )
}
