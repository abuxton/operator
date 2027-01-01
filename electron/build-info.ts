import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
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

/**
 * The same for an app packaged from this folder, which has no git to ask later, so the build keeps it. Undefined for a release:
 * there the version says it all. `commit` is for a build from a commit that only exists on GitHub, and names the one it stands for.
 */
export async function packagedBuildOf(folder: string, version: string, commit?: string): Promise<string | undefined> {
  const build = await buildOf(folder)
  if (!build) return undefined
  const { stdout } = await run('git', ['-C', folder, 'tag', '--points-at', 'HEAD'], { timeout: 3000 })
  if (stdout.split(/\s+/).includes(`v${version}`)) return undefined
  return commit ? commit.slice(0, 7) : build
}

/** Homebrew's folder on arm64 Macs, and on older ones. */
const HOMEBREW = ['/opt/homebrew', '/usr/local']

/** Whether Homebrew installed Operator: it keeps a folder for each app that it did, until it is uninstalled. */
export const isFromBrew = (folders = HOMEBREW) => folders.some((folder) => existsSync(path.join(folder, 'Caskroom', 'operator')))
