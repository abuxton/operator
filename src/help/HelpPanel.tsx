import { useEffect, useLayoutEffect, useMemo, useRef, type Ref } from 'react'
import { capOf, KEYS, keysFor, type KeyId, type KeyPlace } from '../../core/keys'
import type { HelpPart } from '../../core/menu'
import { goToSection } from '../rain/targets'
import { useSettings } from '../shell/settings-context'
import { MAC, useKeys } from '../shell/useKeys'
import { agentLooks, usePlugins } from '../shell/usePlugins'
import { ABOUT } from './about'
import styles from './Help.module.css'
import { Marks } from './Marks'

/** From this width up, the rain makes room for the panel. Below it, the panel covers what it is over. */
const COVERS = '(max-width: 900px)'

/** How far Down goes on from the controls. */
const SCROLL = 60

/** The keys, the marks and what is on the screen, beside it. Not modal, so the keys can be tried while reading them. */
export function HelpPanel({ place, label, controls, part, version, onClose, onGo }: {
  place: KeyPlace
  /** What the screen is called. */
  label: string
  /** Gets the place where the screen puts its controls. */
  controls?: Ref<HTMLDivElement>
  /** What to show first. A new object for each ask. */
  part?: { id: HelpPart } | null
  version: string
  onClose(): void
  /** Left out on a wall, which has no other screens. */
  onGo?(to: 'plugins' | 'settings', section?: string): void
}) {
  const { settings } = useSettings()
  const plugins = usePlugins()?.plugins
  const agents = useMemo(() => [...agentLooks(plugins, settings)], [plugins, settings])
  const panel = useRef<HTMLElement>(null)
  const close = useRef(onClose)
  close.current = onClose

  useLayoutEffect(() => {
    const element = panel.current!
    const before = document.activeElement
    element.focus({ preventScroll: true })
    return () => {
      // Back to where the person was, unless they have gone on to something else.
      const lost = element.contains(document.activeElement) || document.activeElement === document.body
      if (lost && before instanceof HTMLElement) before.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => { if (part) goToSection(part.id === 'marks' ? 'marks' : 'help-keys') }, [part])

  // Focus must not go on under a panel that covers it.
  useEffect(() => {
    const onFocus = (event: FocusEvent) => {
      if (matchMedia(COVERS).matches && !panel.current!.contains(event.target as Node)) close.current()
    }
    document.addEventListener('focusin', onFocus)
    return () => document.removeEventListener('focusin', onFocus)
  }, [])

  useKeys({ back: onClose }, { first: true })

  // Down goes from the top of the help into the controls, and on from there. The browser's own event, because the
  // controls belong to the screen and React would send theirs there.
  useEffect(() => {
    const element = panel.current!
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.key !== 'ArrowDown' && event.key !== 'ArrowUp') || event.metaKey || event.ctrlKey || event.altKey) return
      if ((event.target as Element).closest('[role="toolbar"]')) {
        event.preventDefault()
        element.focus({ preventScroll: true })
        element.scrollTop = event.key === 'ArrowDown' ? SCROLL : 0
      } else if (event.target === element && event.key === 'ArrowDown' && element.scrollTop < 1) {
        const control = element.querySelector<HTMLElement>('[role="toolbar"] [tabindex="0"]')
        if (!control) return
        event.preventDefault()
        control.focus()
      }
    }
    element.addEventListener('keydown', onKeyDown)
    return () => element.removeEventListener('keydown', onKeyDown)
  }, [])

  const { everywhere, here } = keysFor(place)
  const rains = place === 'rain' || place === 'wall'
  return (
    <aside ref={panel} id="help" className={styles.help} tabIndex={-1} aria-labelledby="help-title" data-arrows>
      <header>
        <h2 id="help-title">HELP <span>{label}</span></h2>
        <button onClick={onClose}>CLOSE</button>
      </header>
      <div ref={controls} />
      {here.length > 0 && <section id="help-keys"><h3>Keys on this screen</h3><Keys ids={here} /></section>}
      <section id={here.length > 0 ? undefined : 'help-keys'}>
        <h3>Keys everywhere</h3>
        <Keys ids={settings.singleKeys ? everywhere : everywhere.filter((id) => !KEYS[id].single)} />
        {!settings.singleKeys && <p className={styles.dim}>Single keys are off in Settings, under Keyboard.</p>}
      </section>
      {rains && (
        <section id="marks" aria-label="What the marks mean">
          <h3>The marks</h3>
          {settings.columnOrder === 'random' && <p className={styles.dim}>In the rain, each session has these columns in an order of its own. Effects in Settings can put the agent first.</p>}
          <Marks agents={agents} onAgent={onGo && ((id) => onGo('plugins', id))} />
        </section>
      )}
      <section>
        <h3>What you are looking at</h3>
        <dl>{ABOUT[place].map(([term, text]) => <div key={term}><dt>{term}</dt><dd>{text}</dd></div>)}</dl>
      </section>
      {onGo && (
        <section>
          <h3>More</h3>
          <div className={styles.links}>
            <button onClick={() => onGo('plugins')}>YOUR AGENTS</button>
            <button onClick={() => onGo('settings')}>SETTINGS</button>
            <button onClick={() => onGo('settings', 'about')}>VERSION {version}</button>
          </div>
        </section>
      )}
    </aside>
  )
}

function Keys({ ids }: { ids: KeyId[] }) {
  const { settings: { singleKeys } } = useSettings()
  return (
    <dl className={styles.keys}>
      {ids.filter((id) => singleKeys || !KEYS[id].single).map((id) => {
        const { keys, range, words } = KEYS[id]
        return (
          <div key={id}>
            <dt>{keys.map((key, index) => <span key={key}>{index > 0 && <i>{range ? 'to' : ' '}</i>}<kbd>{capOf(key, MAC)}</kbd></span>)}</dt>
            <dd>{words}</dd>
          </div>
        )
      })}
    </dl>
  )
}
