import { useContext } from 'react'
import { GLIDE_MS } from '../../../core/rain-settle'
import { VOLUME, type Settings, type SettingsPatch } from '../../../core/settings'
import { INSPIRED_BY } from '../../sound/credits'
import { SoundContext } from '../../sound/useSound'
import { useLook } from '../../theme/look'
import styles from './Settings.module.css'

/** The sounds that go with the start-up and the rain. */
export function Sound({ settings: { sound, volume }, locked, onChange }: {
  settings: Pick<Settings, 'sound' | 'volume'>
  locked?: boolean
  onChange(patch: SettingsPatch): void
}) {
  const { accessible } = useLook()
  const { play } = useContext(SoundContext)
  const silent = accessible || !sound || !volume

  return (
    <section id="sound">
      <h2>Sound</h2>
      {accessible && <p className={styles.hint}>Accessible mode is on. Until it is off Operator is silent, so that nothing plays over a screen reader.</p>}
      <p className={styles.hint}>A short sound as Operator starts, as a screen opens and as Downpour turns into Monitors. SOUND in the sidebar is the same switch.</p>
      <fieldset className={styles.lock} disabled={locked}>
        <label className={styles.field}>
          Sound
          <input type="checkbox" checked={sound} onChange={(event) => onChange({ sound: event.target.checked })} />
        </label>
        <label className={styles.field}>
          Volume
          <input type="range" {...VOLUME} value={volume} onChange={(event) => onChange({ volume: Number(event.target.value) })} />
        </label>
      </fieldset>
      <div className={styles.field} role="group" aria-label="Listen to">
        <span>Listen to</span>
        <div className={styles.choices}>
          <button disabled={silent} onClick={() => play('boot')}>START-UP</button>
          <button disabled={silent} onClick={() => play('load', { screen: 6 })}>A SCREEN</button>
          <button disabled={silent} onClick={() => play('settle', { sessions: 9, durationMs: GLIDE_MS })}>MONITORS</button>
        </div>
      </div>
      <div className={styles.field}>
        <span className={styles.explain}>Operator makes these sounds itself. Ideas for them came from sounds on Envato Elements, with thanks to their makers:</span>
        <div className={styles.choices}>
          {INSPIRED_BY.map(({ title, maker, url }) => (
            <button key={url} onClick={() => void window.operator.app.openExternal(url).catch(console.error)}>{title}, by {maker}</button>
          ))}
        </div>
      </div>
    </section>
  )
}
