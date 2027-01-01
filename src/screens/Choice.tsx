import styles from './Counts.module.css'

/** A few options side by side, with one of them on. */
export function Choice<T extends string>({ label, options, value, onChange }: {
  label: string
  options: readonly (readonly [T, string])[]
  value: T
  onChange(value: T): void
}) {
  return (
    <div role="group" aria-label={label} className={styles.choice}>
      <span aria-hidden="true">{label}</span>
      <div>
        {options.map(([id, name]) => <button key={id} aria-pressed={id === value} onClick={() => onChange(id)}>{name}</button>)}
      </div>
    </div>
  )
}
