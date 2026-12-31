import { execFile, spawn } from 'node:child_process'
import { readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import { z } from 'zod'
import type { UpdateRun } from '../core/api'

const FETCH_LIMIT_MS = 60_000
const NAMES_SHOWN = 3

const exec = promisify(execFile)

/** Something the person has to sort out first, in words for them. */
class Problem extends Error {}

/** What scripts/update-clone.mjs needs. Commits are full hashes. */
export interface UpdateJob { from: string; to: string; script: 'dev' | 'start'; node: string; npm: string }

const listed = (names: string[]) => (names.length > NAMES_SHOWN
  ? `${names.slice(0, NAMES_SHOWN).join(', ')} and ${names.length - NAMES_SHOWN} more` : names.join(', '))

/** How this copy was started, from what npm tells the programs it runs. */
function startedBy(env: NodeJS.ProcessEnv): Pick<UpdateJob, 'script' | 'node' | 'npm'> {
  const { npm_lifecycle_event: script, npm_node_execpath: node, npm_execpath: npm } = env
  // yarn and pnpm set these too, and take other arguments.
  if ((script !== 'dev' && script !== 'start') || !node || !npm || path.basename(npm) !== 'npm-cli.js') {
    throw new Problem('Operator can only update itself when it was started with npm run dev or npm start.')
  }
  return { script, node, npm }
}

/** Fetches, and works out what an update would do. It changes no files and no branch of the person's. */
async function plan(folder: string, env: NodeJS.ProcessEnv): Promise<UpdateJob> {
  const started = startedBy(env)
  const git = async (...args: string[]) => (await exec('git', args, {
    cwd: folder, timeout: FETCH_LIMIT_MS, windowsHide: true,
    // There is no terminal to type a password in.
    env: { ...env, GIT_TERMINAL_PROMPT: '0' },
  })).stdout.trimEnd()
  const or = (problem: string) => (error: unknown) => {
    console.warn('Could not update:', error)
    throw new Problem(problem)
  }

  const inside = await git('rev-parse', '--show-prefix').catch(or("This folder isn't a git clone, so Operator can't update it."))
  if (inside) throw new Problem("This folder isn't a git clone of its own, so Operator can't update it.")
  const branch = await git('symbolic-ref', '--short', 'HEAD').catch(or("Your clone isn't on a branch. Switch to one first, such as develop."))
  const changed = (await git('status', '--porcelain', '--untracked-files=no')).split('\n').filter(Boolean).map((line) => line.slice(3))
  if (changed.length) throw new Problem(`Your clone has changes that aren't committed: ${listed(changed)}. Commit or stash them first.`)
  await git('rev-parse', '--verify', '@{upstream}').catch(or(`Your branch ${branch} doesn't follow one on GitHub, so there is nothing to get.`))
  await git('fetch').catch(or("The new commits couldn't be fetched. Check that you're online, and that git fetch works in a terminal."))

  const [from, to] = await Promise.all([git('rev-parse', 'HEAD'), git('rev-parse', '@{upstream}')])
  const contains = (commit: string, other: string) => git('merge-base', '--is-ancestor', other, commit).then(() => true, () => false)
  if (await contains(from, to)) {
    throw new Problem(`There is nothing new on ${branch}.${['develop', 'main'].includes(branch) ? '' : ' A new version may be on another branch, such as develop.'}`)
  }
  if (!await contains(to, from)) throw new Problem(`Your branch ${branch} and the one on GitHub have different commits. Bring them together in a terminal first.`)
  return { from, to, ...started }
}

/** Checks the clone. Gives what to do, or why it can't be done. */
export const planUpdate = (folder: string, env: NodeJS.ProcessEnv): Promise<UpdateJob | { problem: string }> =>
  plan(folder, env).catch((error) => {
    if (error instanceof Problem) return { problem: error.message }
    throw error
  })

const files = (userData: string) => ({ result: path.join(userData, 'update-result.json'), log: path.join(userData, 'update.log') })

/** Starts the update, which waits until Operator has closed. */
export function startUpdate({ node, ...job }: UpdateJob, folder: string, userData: string): Promise<void> {
  // Vite sets this one again itself.
  const env = { ...process.env }
  delete env.VITE_DEV_SERVER_URL
  const child = spawn(node, [path.join(folder, 'scripts/update-clone.mjs'), JSON.stringify({ ...job, folder, pid: process.pid, ...files(userData) })], {
    cwd: folder, env, detached: true, stdio: 'ignore', windowsHide: true,
  })
  child.unref()
  return new Promise((resolve, reject) => { child.once('spawn', resolve).once('error', reject) })
}

const saved = z.object({ from: z.string(), to: z.string(), problem: z.string().optional() })

/** How the update that started this copy went. Told once. */
export async function takeUpdateRun(userData: string): Promise<UpdateRun | undefined> {
  const { result, log } = files(userData)
  try {
    const { from, to, problem } = saved.parse(JSON.parse(await readFile(result, 'utf8')))
    return { from: from.slice(0, 7), to: to.slice(0, 7), ...(problem && { problem: `${problem} The details are in ${log}` }) }
  } catch {
    return undefined
  } finally {
    await rm(result, { force: true }).catch(() => undefined)
  }
}
