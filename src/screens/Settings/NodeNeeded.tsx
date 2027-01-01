import type { FoundProgram } from '../../../core/tools'
import { NODE_LEAST } from '../../../core/skills-cli'
import { CopyButton } from '../../shell/CopyButton'
import styles from './Settings.module.css'

const INSTALL = 'brew install node'
const UNDO = 'brew uninstall node'

/** What to do when `npx` is missing or too old. Operator never installs it itself. */
export function NodeNeeded({ found }: { found: Extract<FoundProgram, { problem: string }> }) {
  return (
    <div className={styles.hint}>
      <p>
        {found.problem === 'too-old' ? `The Node.js here is version ${found.found}. Operator needs ${NODE_LEAST} or later` : `Operator couldn't find Node.js ${NODE_LEAST} or later. It needs it`}
        {' '}to install, update and remove skills, because it does that with <code>npx skills</code>, which runs on Node.js. Everything else works without it.
      </p>
      <p>With Homebrew, run this in a terminal. It adds Node.js for all your programs. <code>{UNDO}</code> takes it away again.</p>
      <div className={styles.field}>
        <code className={styles.path}>{INSTALL}</code>
        <div className={styles.choices}><CopyButton text={INSTALL} /></div>
      </div>
    </div>
  )
}
