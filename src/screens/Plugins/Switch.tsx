import styles from './Plugins.module.css'

export function Switch({ label, on, onChange }: { label: string; on: boolean; onChange(on: boolean): void }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} className={styles.switch} onClick={() => onChange(!on)}>
      {on ? 'ON' : 'OFF'}
    </button>
  )
}
