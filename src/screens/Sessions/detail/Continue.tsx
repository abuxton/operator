import { CopyButton } from '../../../shell/CopyButton'
import styles from '../Sessions.module.css'

/** The command that carries the session on. Shown whole, because part of it comes from the session's own data. */
export function Continue({ command, running, folderGone }: {
  command: string
  running: boolean
  /** The folder it ran in is no longer there. */
  folderGone: boolean
}) {
  if (folderGone) {
    return (
      <section id="session-continue">
        <h3>Continue in a terminal</h3>
        <p className={styles.dim}>The folder it ran in no longer exists, so there is no command that would carry it on.</p>
      </section>
    )
  }
  return (
    <section id="session-continue">
      <h3>Continue in a terminal</h3>
      <code className={styles.command}>{command}</code>
      {running && <p className={styles.dim}>It is still running, so it may be open somewhere already.</p>}
      <CopyButton text={command} className={styles.button} />
    </section>
  )
}
