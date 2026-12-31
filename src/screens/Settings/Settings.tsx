import { useContext, useEffect, useState } from 'react'
import { DENSITIES, SCALE, type SettingsPatch } from '../../../core/settings'
import { ScreenHeader } from '../../ascii/Ascii'
import { sectionTargets, useStreamTargets } from '../../rain/targets'
import { ReplayContext } from '../../shell/navigation-context'
import { useSettings } from '../../shell/settings-context'
import { usePlugins } from '../../shell/usePlugins'
import screen from '../Screen.module.css'
import { Appearance } from './Appearance'
import styles from './Settings.module.css'

const REPOSITORY = 'https://github.com/abuxton/operator'

const TARGETS = sectionTargets({
  colours: 'Colours', 'your-own': 'Your own colours', agents: 'Agents', effects: 'Effects', display: 'Display', about: 'About',
})

// Steps are added in whole percents, so repeated clicks don't drift (0.8 + 0.05 + … ≠ 1).
const stepScale = (scale: number, by: number) =>
  Math.min(SCALE.max, Math.max(SCALE.min, Math.round((scale + by) * 100) / 100))

export default function Settings() {
  const { settings, update } = useSettings()
  const agents = (usePlugins()?.plugins ?? []).flatMap(({ kind, id, name, sigil = '' }) => (kind === 'agent' ? [{ id, name, sigil }] : []))
  const replay = useContext(ReplayContext)
  useStreamTargets(TARGETS)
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
      <ScreenHeader label="SETTINGS" solid="dial">Any colour, not only green. Changes show at once.</ScreenHeader>
      {problem && <p role="alert" className={styles.problem}>ERROR: {problem}</p>}

      <Appearance settings={settings} agents={agents} onChange={save} onReplay={replay} />

      <section id="display">
        <h2>Display</h2>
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

        <label className={styles.field}>
          Show what sessions cost
          <input type="checkbox" checked={settings.showCost} onChange={(event) => save({ showCost: event.target.checked })} />
        </label>
      </section>

      <section id="about">
        <h2>About</h2>
        <div className={styles.field}>
          <span>Operator {version}</span>
          <div className={styles.choices}>
            <button onClick={() => window.operator.app.openExternal(REPOSITORY)}>View on GitHub</button>
          </div>
        </div>
      </section>
    </div>
  )
}
