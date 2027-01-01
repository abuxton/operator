import { useId } from 'react'
import { CopyButton } from '../../shell/CopyButton'
import styles from './Document.module.css'

/** Something to run elsewhere. Operator only shows it and copies it. */
export function Command({ text }: { text: string }) {
  const id = useId()
  return (
    <div className={styles.command}>
      <pre id={id}>{text}</pre>
      <CopyButton text={text} className={styles.copy} describedBy={id} />
    </div>
  )
}
