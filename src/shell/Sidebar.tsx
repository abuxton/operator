import { Banner } from '../ascii/Ascii'
import { SCREENS, type ScreenId } from './screens'
import styles from './Shell.module.css'

export function Sidebar({ current, onSelect }: { current: ScreenId; onSelect(id: ScreenId): void }) {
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
    </nav>
  )
}
