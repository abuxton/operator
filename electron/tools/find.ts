import { access, constants, readdir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import type { FoundProgram } from '../../core/tools'
import { isNewer } from '../../core/version'
import { runTool } from './run'

interface Options {
  /** The path that the person set. Then no other is tried. */
  set?: string
  /** The program beside it whose version counts, if it isn't its own: `npx` is as new as its `node`. */
  asks?: string
  least?: string
  env?: NodeJS.ProcessEnv
  home?: string
  /** Where such programs usually are. For tests. */
  usual?: string[]
}

const VERSION_LIMIT = 10_000

/** Where programs usually are on a Mac or Linux. An app that was opened from the Dock doesn't get a terminal's PATH. */
async function usualFolders(home: string): Promise<string[]> {
  const nvm = path.join(home, '.nvm/versions/node')
  const versions = (await readdir(nvm).catch(() => [])).filter((name) => /^v\d/.test(name)).sort((a, b) => (isNewer(a, b) ? -1 : 1))
  return ['/opt/homebrew/bin', '/usr/local/bin', path.join(home, '.local/bin'), path.join(home, '.volta/bin'), ...versions.map((name) => path.join(nvm, name, 'bin'))]
}

const canRun = (file: string) => Promise.all([access(file, constants.X_OK), stat(file)]).then(([, found]) => found.isFile(), () => false)

async function versionOf(program: string, home: string): Promise<string | undefined> {
  // In the home folder, because some of these pick a version by the project they are in.
  const said = await runTool({ program, args: ['--version'], cwd: home, timeoutMs: VERSION_LIMIT }).catch(() => undefined)
  return said?.code === 0 ? /\d+\.\d+\.\d+/.exec(said.stdout)?.[0] : undefined
}

/** Finds a program, without ever starting a login shell, because that runs the person's own files. */
export async function findProgram(name: string, { set, asks = name, least, env = process.env, home = homedir(), usual }: Options = {}): Promise<FoundProgram> {
  // A PATH can have empty and relative folders, which would mean the folder that Operator was started in.
  const folders = [...(env.PATH ?? '').split(path.delimiter).filter(path.isAbsolute), ...(usual ?? await usualFolders(home))]
  const candidates = set ? [set] : [...new Set(folders)].map((folder) => path.join(folder, name))
  let old: string | undefined
  for (const program of candidates) {
    if (!await canRun(program)) continue
    const version = await versionOf(path.join(path.dirname(program), asks), home)
    if (!version) continue
    if (!least || !isNewer(least, version)) return { path: program, version }
    old ??= version
  }
  return old ? { problem: 'too-old', found: old } : { problem: 'missing' }
}
