import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)

/** The commit and branch of a clone, e.g. `73637b3 develop`. The commit is first, so a long branch can be cut off. Undefined when that can't be told. */
export async function buildOf(folder: string): Promise<string | undefined> {
  const git = async (...args: string[]) => (await run('git', ['-C', folder, ...args], { timeout: 3000 })).stdout.trim()
  try {
    // Another repository around the folder isn't Operator's.
    if (await git('rev-parse', '--show-prefix')) return undefined
    const [branch, commit] = await Promise.all([git('rev-parse', '--abbrev-ref', 'HEAD'), git('rev-parse', '--short', 'HEAD')])
    return branch === 'HEAD' ? commit : `${commit} ${branch}`
  } catch {
    return undefined
  }
}
