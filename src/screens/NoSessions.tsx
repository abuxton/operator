import { useContext } from 'react'
import { Solid } from '../ascii/Ascii'
import { NavigationContext } from '../shell/navigation-context'
import type { Plugins } from '../shell/usePlugins'
import { PluginReasons } from './PluginReasons'
import styles from './Sessions/Sessions.module.css'

/** For a screen that has nothing to show, and why. */
export function NoSessions({ plugins }: { plugins: Plugins }) {
  const goTo = useContext(NavigationContext)
  return (
    <section id="none" className={styles.empty}>
      <Solid name="jack" />
      <h2>No sessions yet</h2>
      <p>Here is why:</p>
      <PluginReasons plugins={plugins} />
      <button className={styles.button} onClick={() => goTo('plugins')}>OPEN PLUGINS</button>
    </section>
  )
}
