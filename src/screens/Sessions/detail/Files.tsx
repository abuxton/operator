import styles from '../Sessions.module.css'
import { Folded } from './Folded'
import { useReveal } from './useReveal'

/** The files a session changed. Each leads to its folder, if Operator may show it. */
export function Files({ sessionKey, files, cwd, canReveal }: { sessionKey: string; files: string[]; cwd?: string; canReveal: boolean }) {
  const { show, problem } = useReveal(sessionKey)
  const short = (file: string) => (cwd && /^[/\\]/.test(file.slice(cwd.length)) && file.startsWith(cwd) ? file.slice(cwd.length + 1) : file)
  return (
    <section id="session-files">
      <h3>Files changed ({files.length})</h3>
      {problem && <p role="alert" className={styles.problem}>{problem}</p>}
      <Folded items={files} limit={20}>
        {(file, index) => (
          <li key={file}>
            {canReveal
              ? <button className={styles.file} title="Show in folder" aria-label={`${short(file)}, show in folder`} onClick={() => show(index)}>{short(file)}</button>
              : short(file)}
          </li>
        )}
      </Folded>
    </section>
  )
}
