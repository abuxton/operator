import styles from './Screen.module.css'

export function Unbuilt({ label, coming }: { label: string; coming: string }) {
  return (
    <div className={styles.screen}>
      <h1>{label}</h1>
      <p className={styles.dim}>{coming} Not built yet.</p>
    </div>
  )
}
