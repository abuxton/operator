// Updates a clone while Operator is closed, then starts it again. electron/clone-update.ts checks the clone and runs this.
// It has to be another process: `npm run dev` ends with the app, and would restart it halfway through the pull.
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { openSync, writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const WAIT_FOR_EXIT_MS = 60_000

/** @type {{ folder: string, pid: number, from: string, to: string, script: 'dev' | 'start', npm: string, result: string, log: string }} */
const { folder, pid, from, to, script, npm, result, log } = JSON.parse(process.argv[2])

const output = openSync(log, 'w')
const stdio = ['ignore', output, output]
const say = (text) => writeFileSync(output, `${text}\n`)

function run(problem, command, args) {
  say(`> ${command} ${args.join(' ')}`)
  const { status, error } = spawnSync(command, args, { cwd: folder, stdio, windowsHide: true })
  if (error) say(String(error))
  if (status !== 0) throw new Error(problem)
}
const git = (problem, ...args) => run(problem, 'git', args)
const npmRun = (problem, ...args) => run(problem, process.execPath, [npm, ...args])
const head = () => execFileSync('git', ['rev-parse', 'HEAD'], { cwd: folder, windowsHide: true }).toString().trim()

function isRunning() {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === 'EPERM'
  }
}

function install() {
  // Without --no-save, npm may rewrite package-lock.json, and the next update would stop at that change.
  npmRun("The new version's packages couldn't be installed.", 'install', '--no-save')
  if (script === 'start') npmRun("The new version couldn't be built.", 'run', 'build')
}

function update() {
  if (head() !== from) throw new Error('The clone changed while Operator was closing.')
  git("The new commits couldn't be added to your branch.", 'merge', '--ff-only', to)
  try {
    install()
  } catch (error) {
    // Nothing of the person's is in between: the clone had no changes, and the branch only moved forward.
    if (head() !== to) throw error
    git(`${error.message} Going back didn't work either.`, 'reset', '--keep', from)
    try {
      install()
    } catch {
      say('Could not put the old packages back.')
    }
    throw new Error(`${error.message} Your clone is back at the version you had.`, { cause: error })
  }
}

for (const end = Date.now() + WAIT_FOR_EXIT_MS; isRunning();) {
  if (Date.now() > end) {
    say('Operator is still open, so nothing was changed.')
    process.exit(1)
  }
  await sleep(100)
}

let problem
try {
  update()
} catch (error) {
  problem = error.message
  say(problem)
}
writeFileSync(result, JSON.stringify({ from, to, problem }))
say(`> npm run ${script}`)
spawn(process.execPath, [npm, 'run', script], { cwd: folder, stdio, detached: true, windowsHide: true }).unref()
