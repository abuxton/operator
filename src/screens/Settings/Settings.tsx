import { useEffect, useState } from 'react'
import { DENSITIES, SCALE, type SettingsPatch } from '../../../core/settings'
import { useSettings } from '../../shell/settings-context'
import screen from '../Screen.module.css'
import styles from './Settings.module.css'

const REPOSITORY = 'https://github.com/abuxton/operator'

// Steps are added in whole percents, so repeated clicks don't drift (0.8 + 0.05 + … ≠ 1).
const stepScale = (scale: number, by: number) =>
  Math.min(SCALE.max, Math.max(SCALE.min, Math.round((scale + by) * 100) / 100))

export default function Settings() {
  const { settings, update } = useSettings()
  const [version, setVersion] = useState('')
  const [problem, setProblem] = useState('')

  useEffect(() => { void window.operator.app.version().then(setVersion) }, [])

  const save = (patch: SettingsPatch) =>
    update(patch).then(
      () => setProblem(''),
      () => setProblem("That change couldn't be saved. Check that your disk isn't full, then try again."),
    )

  return (
    <div className={screen.screen}>
      <h1>SETTINGS</h1>
      {problem && <p role="alert" className={styles.problem}>ERROR: {problem}</p>}

      <div className={styles.field} role="group" aria-label="UI scale">
        <span>UI scale</span>
        <div className={styles.choices}>
          <button aria-label="Smaller" disabled={settings.scale <= SCALE.min}
            onClick={() => save({ scale: stepScale(settings.scale, -SCALE.step) })}>−</button>
          <output>{Math.round(settings.scale * 100)}%</output>
          <button aria-label="Larger" disabled={settings.scale >= SCALE.max}
            onClick={() => save({ scale: stepScale(settings.scale, SCALE.step) })}>+</button>
        </div>
      </div>

      <div className={styles.field} role="group" aria-label="Density">
        <span>Density</span>
        <div className={styles.choices}>
          {DENSITIES.map((density) => (
            <button key={density} aria-pressed={settings.density === density} onClick={() => save({ density })}>
              {density}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.field}>
        <span>Operator {version}</span>
        <div className={styles.choices}>
          <button onClick={() => window.operator.app.openExternal(REPOSITORY)}>View on GitHub</button>
        </div>
      </div>
    </div>
  )
}
