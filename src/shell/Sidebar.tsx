import type { UpdateStatus } from '../../core/api'
import { Banner } from '../ascii/Ascii'
import { SCREENS, type ScreenId } from './screens'
import styles from './Shell.module.css'

/** Which version this is. It leads to About, which has the rest, and says so when there is a newer one. */
function VersionTag({ update: { version, build, latest }, onOpen }: { update: UpdateStatus; onOpen(): void }) {
  return (
    <button
      className={styles.version}
      data-newer={latest ? '' : undefined}
      aria-label={latest ? `Version ${latest.version} is out. You have ${version}.` : `Version ${version}`}
      title={[`Operator ${version}`, build].filter(Boolean).join(', ')}
      onClick={onOpen}
    >
      <b>v{version}</b>
      {latest ? <span className={styles.newer}>{latest.version} OUT</span> : build && <span className={styles.build}>{build}</span>}
    </button>
  )
}

export function Sidebar({ current, update, onSelect, onVersion }: {
  current: ScreenId
  /** Null until it is known. */
  update: UpdateStatus | null
  onSelect(id: ScreenId): void
  onVersion(): void
}) {
  return (
    <nav className={styles.sidebar} aria-label="Screens">
      <div className={styles.brand} role="img" aria-label="Operator"><Banner text="OPERATOR" /></div>
      {SCREENS.map(({ id, label, glyph, group }, index) => (
        <button
          key={id}
          className={styles.item}
          data-first={group === 'bottom' && SCREENS[index - 1]?.group === 'main' ? 'bottom' : undefined}
          aria-current={id === current ? 'page' : undefined}
          onClick={() => onSelect(id)}
        >
          <i aria-hidden="true">{glyph}</i>
          <span className={styles.label}>{label}</span>
        </button>
      ))}
      {update && <VersionTag update={update} onOpen={onVersion} />}
    </nav>
  )
}
