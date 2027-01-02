import type { Accessible } from '../../../core/config'
import type { SettingsPatch } from '../../../core/settings'
import { useLook } from '../../theme/look'
import styles from './Settings.module.css'

const CHOICES: [Accessible, string][] = [['system', 'FOLLOW MY COMPUTER'], ['on', 'ON'], ['off', 'OFF']]
const REPORT = 'https://github.com/abuxton/operator/blob/main/docs/accessibility.md'

/** The one switch for everything that the usual look can't offer. */
export function Accessibility({ value, locked, onChange, act }: {
  value: Accessible
  locked: boolean
  onChange(patch: SettingsPatch): void
  act(action: Promise<unknown>): void
}) {
  const { accessible } = useLook()
  return (
    <section id="accessibility">
      <h2>Accessibility</h2>
      <fieldset className={styles.lock} disabled={locked}>
        <div className={styles.field} role="group" aria-label="Accessible mode">
          <span>Accessible mode</span>
          <div className={styles.choices}>
            {CHOICES.map(([id, label]) => <button key={id} aria-pressed={value === id} onClick={() => onChange({ accessible: id })}>{label}</button>)}
          </div>
        </div>
      </fieldset>
      <p role="status">
        {accessible ? 'It is on.' : 'It is off.'}{value === 'system' && (accessible ? ' Your computer asks for more contrast.' : ' It comes on when your computer asks for more contrast.')}
      </p>
      <p className={styles.hint}>
        The rain falls once when RAIN opens and then stands still. The mode also removes the glow and the scanlines, makes text and lines stronger and small targets larger, and shows the figures beside the charts. Your own settings stay as they are, and are back when it is off.
      </p>
      <p className={styles.hint}>Text size and UI scale are under Display, and single keys under Keyboard. If your computer asks for less motion, nothing moves in either mode.</p>
      <button className={styles.action} onClick={() => act(window.operator.app.openExternal(REPORT))}>WHAT WAS CHECKED, ON GITHUB</button>
    </section>
  )
}
