import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Pressed } from '../../core/keys'
import type { HelpPart, MenuCommand } from '../../core/menu'
import type { RainLayout } from '../../core/rain-layout'
import { textScale, type Settings, type SettingsPatch } from '../../core/settings'
import { HelpPanel } from '../help/HelpPanel'
import { RainLayer } from '../rain/RainLayer'
import { SoundContext, useSound } from '../sound/useSound'
import { LookProvider } from '../theme/LookProvider'
import { useAccessible, useReducedMotion } from '../theme/look'
import { Announcer } from './Announcer'
import { HelpContext, LinkContext, NavigationContext, RainLayoutContext, RefreshContext, ReplayContext, SectionContext, type ScreenLink, type SectionLink } from './navigation-context'
import { createSaver } from './saver'
import { ScreenBoundary } from './ScreenBoundary'
import { SCREENS, type ScreenId } from './screens'
import { SettingsContext } from './settings-context'
import styles from './Shell.module.css'
import { Sidebar } from './Sidebar'
import { StartUp } from './StartUp'
import { TitleBar } from './TitleBar'
import { useArrows } from './useArrows'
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
  const sound = useSound(settings, accessible)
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

  const [link, setLink] = useState<ScreenLink | null>(null)
  const [section, setSection] = useState<{ id: string } | null>(null)
  const [refreshAsked, setRefreshAsked] = useState<object | null>(null)
  /** The start-up ran to its end, so the first screen falls under its hum. */
  const [humming, setHumming] = useState(false)
  const goTo = useCallback((screen: ScreenId, to?: ScreenLink | SectionLink) => {
    setHumming(false)
    setLink(to && !('section' in to) ? { ...to } : null)
    setSection(to && 'section' in to ? { id: to.section } : null)
    setRefreshAsked(null)
    setCurrent(screen)
  }, [])
  const updates = useUpdates()
  const showVersion = useCallback(() => {
    goTo('settings', { section: 'about' })
  }, [goTo])

  const [helping, setHelping] = useState(false)
  /** The part of the help that a menu asked for. */
  const [helpPart, setHelpPart] = useState<{ id: HelpPart } | null>(null)
  const [controls, setControls] = useState<HTMLElement | null>(null)
  const help = useMemo(() => ({
    open: helping,
    controls,
    toggle: () => {
      setHelpPart(null)
      setHelping((now) => !now)
    },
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

  const obey = (command: MenuCommand) => {
    // A question on screen comes first, as it does for the keys.
    if (document.querySelector('dialog:modal')) return
    endBoot()
    switch (command.to) {
      case 'screen':
        goTo(command.screen, command.section ? { section: command.section } : undefined)
        break
      case 'session':
        goTo('sessions', { key: command.key })
        break
      case 'help':
        // The marks are only in the help of the rain.
        if (command.part === 'marks') goTo('rain')
        setHelpPart(command.part ? { id: command.part } : null)
        setHelping(true)
        break
      case 'layout':
        goTo('rain')
        setLayout(command.layout)
        break
      case 'refresh':
        // The rain starts again meanwhile. Other screens follow what is read.
        if (current === 'rain') setRefreshAsked({})
        else window.operator.sessions.refresh().catch(console.error)
    }
  }
  const obeyNow = useRef(obey)
  obeyNow.current = obey
  useEffect(() => {
    const take = () => void window.operator.app.takeCommand().then((command) => { if (command) obeyNow.current(command) }, console.error)
    // A menu may have opened this window.
    take()
    return window.operator.on('menu.chosen', take)
  }, [])

  useEffect(() => void window.operator.window.showing({ screen: current }).catch(console.error), [current])

  useLayoutEffect(() => {
    document.documentElement.dataset.density = settings.density
    document.documentElement.style.setProperty('--op-scale', String(settings.scale))
    document.documentElement.style.setProperty('--op-text-scale', String(textScale(settings)))
  }, [settings])

  // Two frames on, what was rendered is on screen.
  useEffect(() => {
    requestAnimationFrame(() => requestAnimationFrame(() => void window.operator.window.ready()))
  }, [])

  const main = useRef<HTMLElement>(null)
  const arrows = useArrows({ main, screen: current })
  const openNth = ({ number }: Pressed, event: KeyboardEvent) => {
    event.preventDefault()
    arrows.take()
    goTo(SCREENS[number! - 1].id)
  }
  // Any key ends the start-up, and does nothing else. Cmd or Ctrl with a number still opens that screen.
  useKeys({ screensAlways: openNth, ...(!booting && { screens: openNth, help: () => help.toggle() }) }, { singleKeys: settings.singleKeys })

  useTips()

  // What had the focus can go with its screen. The keyboard and screen readers then go on from the new one.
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
        <SoundContext.Provider value={sound}>
          <div className={styles.shell}>
            <TitleBar platform={platform} />
            <Sidebar current={current} update={updates} onSelect={goTo} onVersion={showVersion} helping={help.open} onHelp={() => help.toggle()} singleKeys={settings.singleKeys}
              sound={accessible ? null : settings.sound} onSound={() => void update({ sound: !settings.sound }).catch(console.error)} />
            <main ref={main} className={styles.content} data-beside={help.open && current === 'rain'}>
              <HelpContext.Provider value={help}>
                <NavigationContext.Provider value={goTo}>
                  <ReplayContext.Provider value={replay}>
                    <RainLayoutContext.Provider value={rainLayout}>
                      <LinkContext.Provider value={link}>
                        <SectionContext.Provider value={section}>
                          <RefreshContext.Provider value={refreshAsked}>
                            {!booting && (
                              <RainLayer key={current} screen={SCREENS.findIndex(({ id }) => id === current)} silent={humming}>
                                <ScreenBoundary label={label}>
                                  <Suspense fallback={null}><Screen /></Suspense>
                                </ScreenBoundary>
                              </RainLayer>
                            )}
                          </RefreshContext.Provider>
                        </SectionContext.Provider>
                      </LinkContext.Provider>
                    </RainLayoutContext.Provider>
                  </ReplayContext.Provider>
                </NavigationContext.Provider>
              </HelpContext.Provider>
            </main>
            {helping && !booting && (
              <div className={styles.help}>
                <HelpPanel place={current} label={label} controls={setControls} part={helpPart} version={version} onClose={() => setHelping(false)}
                  onGo={(to, section) => {
                    setHelping(false)
                    goTo(to)
                    if (section) setSection({ id: section })
                  }} />
              </div>
            )}
          </div>
          <Announcer label={label} />
          {booting && !still && <StartUp settings={settings} version={version} onDone={(byItself) => { setHumming(byItself); endBoot() }} />}
        </SoundContext.Provider>
      </LookProvider>
    </SettingsContext.Provider>
  )
}
