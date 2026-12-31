import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { planUpdate, takeUpdateRun, type UpdateJob } from './clone-update'

let root: string
let clone: string
let author: string
const git = (folder: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args],
  { cwd: folder, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
const commit = (folder: string, file: string, text: string) => {
  writeFileSync(path.join(folder, file), text)
  git(folder, 'add', '.')
  git(folder, 'commit', '-qm', file)
  return git(folder, 'rev-parse', 'HEAD')
}
/** Somebody else's new commit, on GitHub. */
const publish = (file: string, text: string) => {
  const hash = commit(author, file, text)
  git(author, 'push', '-q', 'origin', 'develop')
  return hash
}

const env = () => ({ PATH: process.env.PATH, npm_lifecycle_event: 'dev', npm_node_execpath: process.execPath, npm_execpath: path.join(root, 'npm-cli.js') })

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  root = realpathSync(mkdtempSync(path.join(tmpdir(), 'operator-update-')))
  ;[clone, author] = [path.join(root, 'clone'), path.join(root, 'author')]
  git(root, 'init', '-q', '--bare', '-b', 'develop', 'github')
  git(root, 'clone', '-q', path.join(root, 'github'), 'author')
  git(author, 'checkout', '-q', '-B', 'develop')
  commit(author, 'app.txt', 'one')
  git(author, 'push', '-q', '-u', 'origin', 'develop')
  git(root, 'clone', '-q', path.join(root, 'github'), 'clone')
})
afterEach(() => { rmSync(root, { recursive: true, force: true }) })

describe('planUpdate', () => {
  it('finds the new commits without changing anything', async () => {
    const from = git(clone, 'rev-parse', 'HEAD')
    const to = publish('app.txt', 'two')
    writeFileSync(path.join(clone, 'notes.txt'), 'my own')
    expect(await planUpdate(clone, env())).toMatchObject({ from, to, script: 'dev' })
    expect(git(clone, 'rev-parse', 'HEAD')).toBe(from)
    expect(readFileSync(path.join(clone, 'app.txt'), 'utf8')).toBe('one')
  })

  it.each<[string, () => void, string]>([
    ['nothing new', () => undefined, 'nothing new on develop.'],
    ['changes', () => { publish('app.txt', 'two'); writeFileSync(path.join(clone, 'app.txt'), 'mine') }, "aren't committed: app.txt."],
    ['own commits', () => { publish('app.txt', 'two'); commit(clone, 'own.txt', 'mine') }, 'have different commits'],
    ['no branch', () => { git(clone, 'checkout', '-q', '--detach') }, "isn't on a branch"],
    ['a branch of its own', () => { git(clone, 'checkout', '-q', '-b', 'mine') }, "Your branch mine doesn't follow"],
    ['GitHub out of reach', () => { rmSync(path.join(root, 'github'), { recursive: true }) }, "couldn't be fetched"],
    ['no clone', () => { rmSync(path.join(clone, '.git'), { recursive: true }) }, "isn't a git clone"],
  ])('says why it stops: %s', async (_name, prepare, problem) => {
    prepare()
    expect(await planUpdate(clone, env())).toEqual({ problem: expect.stringContaining(problem) })
  })

  it.each([{ npm_lifecycle_event: 'test:e2e' }, { npm_lifecycle_event: undefined }, { npm_execpath: '/usr/lib/yarn.js' }])('only updates what npm started: %o', async (other) => {
    publish('app.txt', 'two')
    expect(await planUpdate(clone, { ...env(), ...other })).toEqual({ problem: expect.stringContaining('npm run dev') })
  })
})

describe('scripts/update-clone.mjs', () => {
  /** Stands in for npm: notes what it was asked, and fails when the clone says so. */
  const FAKE_NPM = `
    const fs = require('node:fs')
    const asked = process.argv.slice(2).join(' ')
    fs.appendFileSync('../asked.txt', asked + ' at ' + fs.readFileSync('app.txt', 'utf8') + '\\n')
    process.exit(asked.startsWith('install') && fs.readFileSync('app.txt', 'utf8') === 'broken' ? 1 : 0)`
  const asked = () => (existsSync(path.join(root, 'asked.txt')) ? readFileSync(path.join(root, 'asked.txt'), 'utf8').trim().split('\n') : [])

  async function run(change: Partial<UpdateJob> = {}, whileOpen?: () => void) {
    writeFileSync(path.join(root, 'npm-cli.js'), FAKE_NPM)
    const job = await planUpdate(clone, env())
    if ('problem' in job) throw new Error(job.problem)
    const userData = path.join(root, 'data')
    mkdirSync(userData)
    // Stands in for Operator, still closing.
    const app = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 400)'])
    const closed = new Promise((resolve) => { app.once('exit', resolve) })
    whileOpen?.()
    const script = spawn(process.execPath, ['scripts/update-clone.mjs', JSON.stringify({
      ...job, ...change, folder: clone, pid: app.pid, result: path.join(userData, 'update-result.json'), log: path.join(userData, 'update.log'),
    })])
    const ended = new Promise((resolve) => { script.once('exit', resolve) })
    await closed
    await ended
    const last = `run ${change.script ?? 'dev'} at`
    await vi.waitFor(() => { expect(asked().at(-1)).toContain(last) }, { timeout: 5000 })
    return { job, went: await takeUpdateRun(userData), again: await takeUpdateRun(userData) }
  }

  it('waits for the app to close, updates, and starts it again', async () => {
    const to = publish('app.txt', 'two')
    const { job, went, again } = await run()
    expect(asked()).toEqual(['install --no-save at two', 'run dev at two'])
    expect(git(clone, 'rev-parse', 'HEAD')).toBe(to)
    expect(git(clone, 'symbolic-ref', '--short', 'HEAD')).toBe('develop')
    expect(went).toEqual({ from: job.from.slice(0, 7), to: to.slice(0, 7) })
    expect(again).toBeUndefined()
  })

  it('builds first for npm start', async () => {
    publish('app.txt', 'two')
    await run({ script: 'start' })
    expect(asked()).toEqual(['install --no-save at two', 'run build at two', 'run start at two'])
  })

  it('goes back to the version that worked when the new one fails', async () => {
    publish('app.txt', 'broken')
    const { job, went } = await run()
    expect(asked()).toEqual(['install --no-save at broken', 'install --no-save at one', 'run dev at one'])
    expect(git(clone, 'rev-parse', 'HEAD')).toBe(job.from)
    expect(went?.problem).toContain("couldn't be installed. Your clone is back at the version you had.")
  })

  it("keeps a file of the person's that is in the way", async () => {
    publish('new.txt', 'theirs')
    writeFileSync(path.join(clone, 'new.txt'), 'mine')
    const { job, went } = await run()
    expect(readFileSync(path.join(clone, 'new.txt'), 'utf8')).toBe('mine')
    expect(git(clone, 'rev-parse', 'HEAD')).toBe(job.from)
    expect(went?.problem).toContain("couldn't be added to your branch")
    expect(asked()).toEqual(['run dev at one'])
  })

  it('changes nothing when the clone moved in the meantime', async () => {
    publish('app.txt', 'two')
    const { went } = await run({}, () => { commit(clone, 'own.txt', 'mine') })
    expect(went?.problem).toContain('changed while Operator was closing')
    expect(asked()).toEqual(['run dev at one'])
  })
})
