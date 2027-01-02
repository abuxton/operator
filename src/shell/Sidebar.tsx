import type { UpdateStatus } from '../../core/api'
import { Banner } from '../ascii/Ascii'
import { SCREENS, type ScreenId } from './screens'
import styles from './Shell.module.css'
import { MAC } from './useKeys'

/** Which version this is. It leads to About, which has the rest, and says so when there is a newer one. */
function VersionTag({ update: { version, build, latest, ran }, onOpen }: { update: UpdateStatus; onOpen(): void }) {
  const news = ran?.problem ? 'UPDATE FAILED' : latest ? `${latest.version} OUT` : undefined
  return (
    <button
      className={styles.version}
      // What it shows, whole, so that it can also be called by what people see.
      aria-label={['Version', `v${version}`, news ?? build].filter(Boolean).join(' ')}
      title={[`Operator ${version}`, build].filter(Boolean).join(', ')}
      onClick={onOpen}
    >
      <b>v{version}</b>{' '}
      {news ? <span className={styles.newer}>{news}</span> : build && <span className={styles.build}>{build}</span>}
    </button>
  )
}

export function Sidebar({ current, update, onSelect, onVersion, helping, onHelp, singleKeys, sound, onSound }: {
  current: ScreenId
  /** Null until it is known. */
  update: UpdateStatus | null
  onSelect(id: ScreenId): void
  onVersion(): void
  helping: boolean
  onHelp(): void
  /** Shows the key beside each screen. */
  singleKeys: boolean
  /** Null in accessible mode, which has none. */
  sound: boolean | null
  onSound(): void
}) {
  return (
    <nav className={styles.sidebar} aria-label="Screens" data-sidebar>
      <div className={styles.brand} role="img" aria-label="Operator"><Banner text="OPERATOR" /></div>
      {SCREENS.map(({ id, label, glyph, group }, index) => (
        <button
          key={id}
          className={styles.item}
          data-first={group === 'bottom' && SCREENS[index - 1]?.group === 'main' ? 'bottom' : undefined}
          aria-current={id === current ? 'page' : undefined}
          aria-keyshortcuts={`${singleKeys ? `${index + 1} ` : ''}${MAC ? 'Meta' : 'Control'}+${index + 1}`}
          onClick={() => onSelect(id)}
        >
          <i aria-hidden="true">{glyph}</i>
          <span className={styles.label}>{label}</span>
          {singleKeys && <kbd aria-hidden="true">{index + 1}</kbd>}
        </button>
      ))}
      <button className={styles.item} aria-expanded={helping} aria-controls="help" aria-keyshortcuts={singleKeys ? '? h' : undefined} onClick={onHelp}>
        <i aria-hidden="true">?</i>
        <span className={styles.label}>HELP</span>
        {singleKeys && <kbd aria-hidden="true">h</kbd>}
      </button>
      {sound !== null && (
        <button className={styles.item} aria-pressed={sound} onClick={onSound}>
          <i aria-hidden="true">♪</i>
          <span className={styles.label}>SOUND</span>
          <kbd aria-hidden="true">{sound ? 'ON' : 'OFF'}</kbd>
        </button>
      )}
      {update && <VersionTag update={update} onOpen={onVersion} />}
    </nav>
  )
}
