import { COLUMN_ORDERS, EFFECTS, RAIN_GLYPHS, colorOfAgent, pickPreset, presetOf, type Settings, type SettingsPatch } from '../../../core/settings'
import { PRESETS, type PresetName } from '../../../core/palette'
import { AgentMark } from '../../shell/AgentMark'
import { useLook } from '../../theme/look'
import styles from './Settings.module.css'

export interface Agent { id: string; name: string; sigil: string; icon?: string }

interface Props {
  settings: Settings
  agents: Agent[]
  /** Nothing can be saved now. */
  locked?: boolean
  onChange(patch: SettingsPatch): void
  onReplay(): void
}

const SLIDERS = [['glow', 'Glow'], ['rainSpeed', 'Rain speed'], ['rainDensity', 'Rain density'], ['rainFill', 'Background rain']] as const
const SWITCHES = [['scanlines', 'Scanlines'], ['rain', 'Falling rain'], ['surprises', 'Surprises']] as const

/** Colours and effects. Every change shows at once. */
export function Appearance({ settings, agents, locked, onChange, onReplay }: Props) {
  const { accessible, palette } = useLook()
  const preset = presetOf(settings)
  // Before there are agents, show the shades they will get.
  const shown: Agent[] = agents.length ? agents : ['First', 'Second', 'Third'].map((name) => ({ id: name, name: `${name} agent`, sigil: '●' }))
  const order = agents.length ? settings.agentOrder : shown.map(({ id }) => id)
  const colorOf = (id: string) => colorOfAgent({ ...settings, agentOrder: order }, id)

  return (
    <>
      <fieldset className={styles.lock} disabled={locked}>
        <section id="colours">
          <h2>Colours</h2>
          <div className={styles.presets}>
            {(Object.keys(PRESETS) as PresetName[]).map((name) => (
              <button key={name} aria-pressed={preset === name} onClick={() => onChange(pickPreset(name))}
                style={{ background: PRESETS[name].background, color: PRESETS[name].accent }}>
                <i aria-hidden="true">ｦｱｳｴｵｶｷｹ</i>{name}
              </button>
            ))}
          </div>
        </section>

        <section id="your-own">
          <h2>Your own{!preset && ' (in use)'}</h2>
          {(['accent', 'background'] as const).map((which) => (
            <label key={which} className={styles.field}>
              {which === 'accent' ? 'Accent' : 'Background'}
              <input type="color" value={settings[which]} onChange={(event) => onChange({ [which]: event.target.value })} />
            </label>
          ))}
          <p className={styles.adjusted} role="status">
            {palette.adjusted && 'Text uses a lighter or darker shade of this accent so it stays readable.'}
          </p>
        </section>

        <section id="agents">
          <h2>Agents</h2>
          {!agents.length && <p className={styles.hint}>No agents connected yet. These are the shades they will get, and you'll be able to change each one.</p>}
          {shown.map(({ id, name, sigil, icon }) => (
            <label key={id} className={styles.field}>
              <span><b style={{ color: colorOfAgent({ ...settings, agentOrder: order }, id, accessible) }} aria-hidden="true"><AgentMark sigil={sigil} icon={settings.agentIcons ? icon : undefined} /></b> {name}</span>
              <input type="color" value={colorOf(id)} disabled={!agents.length}
                onChange={(event) => onChange({ agentColors: { ...settings.agentColors, [id]: event.target.value } })} />
            </label>
          ))}
          <label className={styles.field}>
            Icons instead of letters
            <input type="checkbox" checked={settings.agentIcons} onChange={(event) => onChange({ agentIcons: event.target.checked })} />
          </label>
          {agents.length > 0 && (
            <button className={styles.action} onClick={() => onChange({ agentColors: {} })}>MATCH AGENTS TO THE ACCENT</button>
          )}
        </section>
      </fieldset>

      <section id="effects">
        <h2>Effects</h2>
        {accessible && <p className={styles.hint}>Accessible mode is on. Until it is off there is no glow, scanlines, falling or background rain, and the agent comes first.</p>}
        <fieldset className={styles.lock} disabled={locked}>
          {SLIDERS.map(([key, label]) => (
            <label key={key} className={styles.field}>
              {label}
              <input type="range" {...EFFECTS[key]} value={settings[key]} onChange={(event) => onChange({ [key]: Number(event.target.value) })} />
            </label>
          ))}
          <div className={styles.field} role="group" aria-label="Rain characters">
            <span>Rain characters</span>
            <div className={styles.choices}>
              {RAIN_GLYPHS.map((set) => (
                <button key={set} aria-pressed={settings.rainGlyphs === set} onClick={() => onChange({ rainGlyphs: set })}>{set.toUpperCase()}</button>
              ))}
            </div>
          </div>
          <div className={styles.field} role="group" aria-label="Order of a session's columns">
            <span>Order of a session's columns</span>
            <div className={styles.choices}>
              {COLUMN_ORDERS.map((order) => (
                <button key={order} aria-pressed={settings.columnOrder === order} onClick={() => onChange({ columnOrder: order })}>{order.toUpperCase().replace('-', ' ')}</button>
              ))}
            </div>
          </div>
          {SWITCHES.map(([key, label]) => (
            <label key={key} className={styles.field}>
              {label}
              <input type="checkbox" checked={settings[key]} onChange={(event) => onChange({ [key]: event.target.checked })} />
            </label>
          ))}
        </fieldset>
        <button className={styles.action} onClick={onReplay}>PLAY THE START-UP AGAIN</button>
      </section>
    </>
  )
}
