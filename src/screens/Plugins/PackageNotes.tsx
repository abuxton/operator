import type { PluginStatus } from '../../../core/plugins'
import styles from './Plugins.module.css'

const ACCESS = [['reads', 'Reads'], ['writes', 'Changes'], ['network', 'Connects to']] as const

/** What the package says it touches, and what it has logged. */
export function PackageNotes({ plugin: { packageId, version, access, log } }: { plugin: PluginStatus }) {
  const declared = ACCESS.filter(([key]) => access[key].length)
  return (
    <div className={styles.notes}>
      <details>
        <summary>Package {packageId} {version}: access</summary>
        {declared.length
          ? <ul>{declared.map(([key, word]) => <li key={key}>{word} {access[key].join(', ')}</li>)}</ul>
          : <p>It says it uses no files and no network.</p>}
        <p className={styles.facts}>This is what the plugin declares. Operator doesn't enforce it.</p>
      </details>
      <details>
        <summary>Log ({log.length})</summary>
        <pre className={styles.log} tabIndex={0} aria-label={`Log of ${packageId}`}>
          {log.map(({ at, level, message }) => `${new Date(at).toLocaleTimeString()} ${level.toUpperCase()} ${message}`).join('\n') || 'Nothing yet.'}
        </pre>
      </details>
    </div>
  )
}
