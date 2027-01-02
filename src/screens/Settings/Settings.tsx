import { useContext, useEffect, useState } from 'react'
import { settingsSections } from '../../../core/menu'
import { DENSITIES, FONT_SIZE, SCALE, type SettingsPatch } from '../../../core/settings'
import { ScreenHeader } from '../../ascii/Ascii'
import { goToSection, sectionTargets, useStreamTargets } from '../../rain/targets'
import { HelpContext, ReplayContext, SectionContext } from '../../shell/navigation-context'
import { reasonOf } from '../../shell/reason'
import { useSettings } from '../../shell/settings-context'
import { MAC } from '../../shell/useKeys'
import { choicesOf, usePlugins } from '../../shell/usePlugins'
import { useUpdates } from '../../shell/useUpdates'
import screen from '../Screen.module.css'
import { About } from './About'
import { Accessibility } from './Accessibility'
import { Appearance } from './Appearance'
import { AutoTags } from './AutoTags'
import { ConfigFile } from './ConfigFile'
import { KeptNotes } from './KeptNotes'
import { KeptNumbers } from './KeptNumbers'
import { MenuBar } from './MenuBar'
import { Programs } from './Programs'
import styles from './Settings.module.css'
import { Sound } from './Sound'
import { useConfigFile } from './useConfigFile'

const HOURS: [number, string][] = [[6, '6 hours'], [24, '24 hours'], [72, '3 days'], [168, '7 days']]

const SETTLE_AFTER: [number, string][] = [[6, '6 seconds'], [30, '30 seconds'], [60, '1 minute'], [300, '5 minutes']]

const TARGETS = sectionTargets(Object.fromEntries(settingsSections(MAC)))

// Steps are added in whole percents, so repeated clicks don't drift (0.8 + 0.05 + … ≠ 1).
const stepScale = (scale: number, by: number) =>
  Math.min(SCALE.max, Math.max(SCALE.min, Math.round((scale + by) * 100) / 100))

export default function Settings() {
  const { settings, update } = useSettings()
  const plugins = usePlugins()
  const agents = (plugins?.plugins ?? []).flatMap(({ kind, id, name, sigil = '', icon }) => (kind === 'agent' ? [{ id, name, sigil, icon }] : []))
  const here = choicesOf(plugins?.plugins ?? []).agents
  const startsWithNobody = settings.startAgent !== 'all' && plugins && !here.some(({ id }) => id === settings.startAgent)
  const replay = useContext(ReplayContext)
  const help = useContext(HelpContext)
  useStreamTargets(TARGETS)
  const [problem, setProblem] = useState('')

  const updates = useUpdates()
  const asked = useContext(SectionContext)

  const act = (action: Promise<unknown>) => void action.then(() => setProblem(''), (error) => setProblem(reasonOf(error)))
  const save = (patch: SettingsPatch) => act(update(patch))
  const file = useConfigFile()
  const locked = Boolean(file?.locked)
  // Before everything has its size, the section would move away again.
  const settled = Boolean(plugins && updates && file)
  useEffect(() => { if (asked && settled) goToSection(asked.id) }, [asked, settled])
  // What went wrong with a save is no longer true once the file is right.
  useEffect(() => setProblem(''), [file])

  return (
    <div className={screen.screen}>
      <ScreenHeader label="SETTINGS" solid="dial">Any colour, not only green. Changes show at once.</ScreenHeader>
      {problem && <p role="alert" className={styles.problem}>ERROR: {problem}</p>}

      {file && (file.locked || file.problems.length > 0) && (
        <p role="alert" className={styles.problem}>
          {file.locked ?? 'Some settings in config.json are wrong.'}{' '}
          <button className={styles.toProblems} onClick={() => goToSection('config-file')}>SHOW</button>
        </p>
      )}

      <Accessibility value={settings.accessible} locked={locked} onChange={save} act={act} />

      <Appearance settings={settings} agents={agents} locked={locked} onChange={save} onReplay={replay} />

      <Sound settings={settings} locked={locked} onChange={save} />

      <fieldset className={styles.lock} disabled={locked}>
        <section id="home">
          <h2>Home screen</h2>
          <div className={styles.field} role="group" aria-label="The rain falls">
            <span>The rain falls</span>
            <div className={styles.choices}>
              <button aria-pressed={!settings.rainSettles} onClick={() => save({ rainSettles: false })}>Forever</button>
              <button aria-pressed={settings.rainSettles} onClick={() => save({ rainSettles: true })}>For a while</button>
            </div>
          </div>
          {settings.rainSettles && (
            <div className={styles.field} role="group" aria-label="Then settles into Monitors after">
              <span>Then settles into Monitors after</span>
              <div className={styles.choices}>
                {SETTLE_AFTER.map(([seconds, label]) => (
                  <button key={seconds} aria-pressed={settings.rainSettleAfter === seconds} onClick={() => save({ rainSettleAfter: seconds })}>{label}</button>
                ))}
              </div>
            </div>
          )}
          <div className={styles.field} role="group" aria-label="Show sessions active in the last">
            <span>Show sessions active in the last</span>
            <div className={styles.choices}>
              {HOURS.map(([hours, label]) => (
                <button key={hours} aria-pressed={settings.rainHours === hours} onClick={() => save({ rainHours: hours })}>{label}</button>
              ))}
            </div>
          </div>
        </section>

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

          <div className={styles.field} role="group" aria-label="Text size">
            <span>Text size</span>
            <div className={styles.choices}>
              <button aria-label="Decrease text size" disabled={settings.fontSize <= FONT_SIZE.min}
                onClick={() => save({ fontSize: Math.max(FONT_SIZE.min, settings.fontSize - 1) })}>−</button>
              <output>{settings.fontSize} px</output>
              <button aria-label="Increase text size" disabled={settings.fontSize >= FONT_SIZE.max}
                onClick={() => save({ fontSize: Math.min(FONT_SIZE.max, settings.fontSize + 1) })}>+</button>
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

          {here.length > 1 && (
            <div className={styles.field} role="group" aria-label="SESSIONS, TOKENS and ACTIVITY start with">
              <span>SESSIONS, TOKENS and ACTIVITY start with</span>
              <div className={styles.choices}>
                {[{ id: 'all', name: 'Every agent' }, ...here].map(({ id, name }) => (
                  <button key={id} aria-pressed={settings.startAgent === id} onClick={() => save({ startAgent: id })}>{name}</button>
                ))}
              </div>
              {startsWithNobody && <p className={styles.hint}>Set to {settings.startAgent}, which isn't here now, so they start with every agent.</p>}
            </div>
          )}

          <label className={styles.field}>
            Show what sessions cost
            <input type="checkbox" checked={settings.showCost} onChange={(event) => save({ showCost: event.target.checked })} />
          </label>
        </section>
      </fieldset>

      {MAC && <MenuBar settings={settings} locked={locked} save={save} />}

      <section id="keyboard">
        <h2>Keyboard</h2>
        <fieldset className={styles.lock} disabled={locked}>
          <label className={styles.field}>
            Single keys, such as ? for help and 1 for RAIN
            <input type="checkbox" checked={settings.singleKeys} onChange={(event) => save({ singleKeys: event.target.checked })} />
          </label>
        </fieldset>
        <p className={styles.hint}>They never do anything while you type. Switch them off if they get in the way of a screen reader or of speaking to your computer.</p>
        <button className={styles.action} aria-expanded={help.open} aria-controls="help" onClick={() => help.toggle()}>SHOW EVERY KEY</button>
      </section>

      <AutoTags rules={settings.autoTags} locked={locked} save={(autoTags) => save({ autoTags })} />

      <KeptNotes agents={agents} act={act} />

      <KeptNumbers act={act} />

      <Programs npxPath={settings.npxPath} locked={locked} onChange={save} />

      <ConfigFile status={file} act={act} />

      <About status={updates} checks={settings.checkForUpdates} locked={locked} onChecks={(on) => save({ checkForUpdates: on })} act={act} />
    </div>
  )
}
