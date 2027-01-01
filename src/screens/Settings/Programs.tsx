import { useCallback, useEffect, useState } from 'react'
import type { ConfigPatch } from '../../../core/config'
import type { FoundProgram } from '../../../core/tools'
import { reasonOf } from '../../shell/reason'
import { NodeNeeded } from './NodeNeeded'
import styles from './Settings.module.css'

/** The programs of others that Operator runs, and where they are. */
export function Programs({ npxPath, locked, onChange }: { npxPath: string; locked: boolean; onChange(patch: Pick<ConfigPatch, 'npxPath'>): void }) {
  const [found, setFound] = useState<FoundProgram | null>(null)
  const [problem, setProblem] = useState('')
  const [typed, setTyped] = useState(npxPath)
  const look = useCallback(() => {
    setFound(null)
    setProblem('')
    window.operator.skills.program().then(setFound, (error) => setProblem(reasonOf(error)))
  }, [])
  useEffect(() => { setTyped(npxPath); look() }, [npxPath, look])
  const path = typed.trim()
  const whole = path === '' || /^(?:\/|[A-Za-z]:[\\/])/.test(path)

  return (
    <section id="programs">
      <h2>Programs</h2>
      <p className={styles.hint}>Operator installs skills with <code>npx</code>, which comes with Node.js. It looks for it where such programs usually are. If yours is somewhere else, say where.</p>
      <div className={styles.field}>
        <span role="status">
          {problem || (!found ? 'Looking for npx...' : 'path' in found ? <>Found <code className={styles.path}>{found.path}</code>, with Node.js {found.version}.</>
            : npxPath ? 'There is no npx that works at this path.' : 'npx was not found.')}
        </span>
        <div className={styles.choices}><button onClick={look}>CHECK AGAIN</button></div>
      </div>
      <form className={styles.field} onSubmit={(event) => { event.preventDefault(); if (whole) onChange({ npxPath: path }) }}>
        <label htmlFor="npx-path">Path of npx</label>
        <div className={styles.choices}>
          <input id="npx-path" value={typed} disabled={locked} placeholder="Operator looks for it" aria-invalid={!whole} aria-describedby={whole ? undefined : 'npx-path-wrong'} onChange={(event) => setTyped(event.target.value)} />
          <button disabled={locked || path === npxPath || !whole}>SAVE</button>
        </div>
      </form>
      {!whole && <p id="npx-path-wrong" className={styles.problem}>Give the whole path, starting with /.</p>}
      {found && 'problem' in found && <NodeNeeded found={found} />}
    </section>
  )
}
