import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { SessionLink } from '../../core/api'
import type { Pressed } from '../../core/keys'
import type { RainLayout } from '../../core/rain-layout'
import { textScale, type Settings, type SettingsPatch } from '../../core/settings'
import { HelpPanel } from '../help/HelpPanel'
import { RainLayer } from '../rain/RainLayer'
import { LookProvider } from '../theme/LookProvider'
import { useAccessible, useReducedMotion } from '../theme/look'
import { Announcer } from './Announcer'
import { HelpContext, LinkContext, NavigationContext, RainLayoutContext, ReplayContext, SectionContext } from './navigation-context'
import { createSaver } from './saver'
import { ScreenBoundary } from './ScreenBoundary'
import { SCREENS, type ScreenId } from './screens'
import { SettingsContext } from './settings-context'
import styles from './Shell.module.css'
import { Sidebar } from './Sidebar'
import { StartUp } from './StartUp'
import { TitleBar } from './TitleBar'
import { useKeys } from './useKeys'
import { useTips } from './useTips'
import { useUpdates } from './useUpdates'

const BOOTED = 'operator-booted'

export function App({ initialSettings, platform, version }: {
  initialSettings: Settings
  platform: string
  version: string
}) {
  const [current, setCurrent] = useState<ScreenId>('rain')
  const [settings, setSettings] = useState(initialSettings)
  const lessMotion = useReducedMotion()
  const accessible = useAccessible(settings)
  const still = lessMotion || accessible
  // Reloading the page isn't a new launch.
  const [booting, setBooting] = useState(!still && !sessionStorage.getItem(BOOTED))
  const [save] = useState(() => createSaver<SettingsPatch>((patch) => window.operator.settings.set(patch)))

  const saving = useRef(0)
  /** Takes the settings as they are now, unless a newer change of our own is still on its way. */
  const refresh = useCallback(async () => {
    if (saving.current) return
    const next = await window.operator.settings.get()
    // The same object while nothing changed, so the rain isn't prepared again.
    if (!saving.current) setSettings((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next))
  }, [])
  // Somebody edited the config file, or reset it.
  useEffect(() => window.operator.on('settings.changed', () => { refresh().catch(console.error) }), [refresh])

  const update = useCallback(async (patch: SettingsPatch) => {
    // Shown at once and saved behind it, so colours and sliders follow the pointer.
    setSettings((now) => ({ ...now, ...patch }))
    saving.current++
    try {
      await save(patch)
    } finally {
      saving.current--
      await refresh()
    }
  }, [save, refresh])
  const access = useMemo(() => ({ settings, update }), [settings, update])

  const [layout, setLayout] = useState<RainLayout | null>(null)
  const rainLayout = useMemo((): [RainLayout | null, (layout: RainLayout) => void] => [layout, setLayout], [layout])

  const [link, setLink] = useState<SessionLink | null>(null)
  const [section, setSection] = useState<{ id: string } | null>(null)
  const goTo = useCallback((screen: ScreenId, to?: SessionLink) => {
    setLink(to ? { ...to } : null)
    setSection(null)
    setCurrent(screen)
  }, [])
  const updates = useUpdates()
  const showVersion = useCallback(() => {
    goTo('settings')
    setSection({ id: 'about' })
  }, [goTo])

  const [helping, setHelping] = useState(false)
  const [controls, setControls] = useState<HTMLElement | null>(null)
  const help = useMemo(() => ({
    open: helping,
    controls,
    toggle: () => setHelping((now) => !now),
  }), [helping, controls])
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
    setLayout(null)
    setHelping(false)
    // When nothing may move there is no start-up, so nothing would end it.
    setBooting(!still)
  }, [still])
  useEffect(() => { if (still) endBoot() }, [still, endBoot])

  useLayoutEffect(() => {
    document.documentElement.dataset.density = settings.density
    document.documentElement.style.setProperty('--op-scale', String(settings.scale))
    document.documentElement.style.setProperty('--op-text-scale', String(textScale(settings)))
  }, [settings])

  // Two frames on, what was rendered is on screen.
  useEffect(() => {
    requestAnimationFrame(() => requestAnimationFrame(() => void window.operator.window.ready()))
  }, [])

  const openNth = ({ number }: Pressed, event: KeyboardEvent) => {
    event.preventDefault()
    goTo(SCREENS[number! - 1].id)
  }
  // Any key ends the start-up, and does nothing else. Cmd or Ctrl with a number still opens that screen.
  useKeys({ screensAlways: openNth, ...(!booting && { screens: openNth, help: () => help.toggle() }) }, { singleKeys: settings.singleKeys })

  useTips()

  // What had the focus can go with its screen. The keyboard and screen readers then go on from the new one.
  const main = useRef<HTMLElement>(null)
  const before = useRef(current)
  useEffect(() => {
    if (before.current === current) return
    before.current = current
    const element = main.current
    if (!element || document.activeElement !== document.body) return
    // Only for now: otherwise every click between two buttons would take the focus there.
    element.tabIndex = -1
    element.addEventListener('blur', () => element.removeAttribute('tabindex'), { once: true })
    element.focus({ preventScroll: true })
  }, [current])

  const { label, component: Screen } = SCREENS.find(({ id }) => id === current)!

  return (
    <SettingsContext.Provider value={access}>
      <LookProvider settings={settings}>
        <div className={styles.shell}>
          <TitleBar platform={platform} />
          <Sidebar current={current} update={updates} onSelect={goTo} onVersion={showVersion} helping={help.open} onHelp={() => help.toggle()} singleKeys={settings.singleKeys} />
          <main ref={main} className={styles.content} data-beside={help.open && current === 'rain'}>
            <HelpContext.Provider value={help}>
              <NavigationContext.Provider value={goTo}>
                <ReplayContext.Provider value={replay}>
                  <RainLayoutContext.Provider value={rainLayout}>
                    <LinkContext.Provider value={link}>
                      <SectionContext.Provider value={section}>
                        {!booting && (
                          <RainLayer key={current}>
                            <ScreenBoundary label={label}>
                              <Suspense fallback={null}><Screen /></Suspense>
                            </ScreenBoundary>
                          </RainLayer>
                        )}
                      </SectionContext.Provider>
                    </LinkContext.Provider>
                  </RainLayoutContext.Provider>
                </ReplayContext.Provider>
              </NavigationContext.Provider>
            </HelpContext.Provider>
          </main>
          {helping && !booting && (
            <div className={styles.help}>
              <HelpPanel place={current} label={label} controls={setControls} version={version} onClose={() => setHelping(false)}
                onGo={(to, section) => {
                  setHelping(false)
                  goTo(to)
                  if (section) setSection({ id: section })
                }} />
            </div>
          )}
        </div>
        <Announcer label={label} />
        {booting && !still && <StartUp settings={settings} version={version} onDone={endBoot} />}
      </LookProvider>
    </SettingsContext.Provider>
  )
}
