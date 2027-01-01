import type { Settings, SettingsPatch } from '../../../core/settings'
import styles from './Settings.module.css'

/** Operator's icon at the top right of a Mac's screen. */
export function MenuBar({ settings, locked, save }: { settings: Settings; locked: boolean; save(patch: SettingsPatch): void }) {
  return (
    <section id="menu-bar">
      <h2>Menu bar</h2>
      <fieldset className={styles.lock} disabled={locked}>
        <label className={styles.field}>
          Show Operator in the menu bar
          <input type="checkbox" checked={settings.menuBarIcon} onChange={(event) => save({ menuBarIcon: event.target.checked })} />
        </label>
        {settings.menuBarIcon && (
          <label className={styles.field}>
            Show session names in its menu
            <input type="checkbox" checked={settings.menuBarNames} onChange={(event) => save({ menuBarNames: event.target.checked })} />
          </label>
        )}
      </fieldset>
      <p className={styles.hint}>
        The icon turns into an upside-down R when a session waits for you. While no window is open, Operator reads your sessions every 30 seconds
        for it, and not at all without it. Names are off at first, because others may see your screen.
      </p>
    </section>
  )
}
