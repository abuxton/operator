import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SkillSource } from '../../core/skills-cli'
import { openSkillStore } from '../skill-store'
import { createChanger } from './change'
import { createSkillsCli } from './cli'
import { createStager } from './stage'

// These run the real tool, in folders of their own. It comes from npm once. Operator doesn't look for programs on Windows yet.
const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'operator-real-tool-')))
const at = (...parts: string[]) => path.join(base, ...parts)
const cli = createSkillsCli({ npxPath: () => '', folder: at('tool') })
const CACHE = path.join(os.homedir(), '.npm')

function home() {
  fs.rmSync(at('home'), { recursive: true, force: true })
  fs.mkdirSync(at('home'))
  if (!fs.existsSync(CACHE)) fs.mkdirSync(CACHE)
  fs.symlinkSync(CACHE, at('home/.npm'))
  vi.stubEnv('HOME', at('home'))
  for (const name of ['XDG_STATE_HOME', 'XDG_CONFIG_HOME', 'CLAUDECODE', 'AI_AGENT']) vi.stubEnv(name, undefined)
}
home()
const works = process.platform !== 'win32' && await cli.agents().then(() => true, (error) => {
  if (process.env.CI) throw error
  console.warn(`The tests of the real skills tool are left out: ${error.message}`)
  return false
})
afterAll(() => { vi.unstubAllEnvs(); fs.rmSync(base, { recursive: true, force: true }) })

const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=demo', '-c', 'user.email=demo@example.com', ...args], { cwd: at('source'), stdio: 'pipe' })
const put = (name: string, body: string) => {
  fs.mkdirSync(at('source/skills', name), { recursive: true })
  fs.writeFileSync(at('source/skills', name, 'SKILL.md'), `---\nname: ${path.basename(name)}\ndescription: Does ${name}.\n---\n${body}\n`)
}
const commit = () => { git('add', '-A'); git('commit', '-qm', 'change') }
/** Every file and link under a folder, with what is in it. */
const picture = (dir: string): Record<string, string> => Object.fromEntries(fs.readdirSync(dir, { recursive: true, withFileTypes: true }).map((entry) => {
  const full = path.join(entry.parentPath, entry.name)
  return [path.relative(dir, full), entry.isSymbolicLink() ? `-> ${fs.readlinkSync(full)}` : entry.isFile() ? fs.readFileSync(full, 'utf8') : '/']
}).filter(([name]) => !name.startsWith('.npm')))

describe.runIf(works)('with the real skills tool', { timeout: 60_000 }, () => {
  let source: SkillSource
  let project: { projectDir: string }
  let stager: ReturnType<typeof createStager>
  const trash = vi.fn(async (folder: string) => fs.rmSync(folder, { recursive: true }))
  const changer = createChanger({ cli, folder: at('copies'), home: at('home'), env: {}, trash })
  const lock = () => JSON.parse(fs.readFileSync(path.join(project.projectDir, 'skills-lock.json'), 'utf8')).skills

  beforeAll(() => { source = { kind: 'git', source: `file://${at('source')}` } })
  beforeEach(async () => {
    home()
    for (const dir of ['source', 'project', 'copies', 'stage']) fs.rmSync(at(dir), { recursive: true, force: true })
    for (const dir of ['source', 'project']) fs.mkdirSync(at(dir))
    git('init', '-q')
    for (const name of ['one', 'two', 'three']) put(name, 'First.')
    commit()
    project = { projectDir: at('project') }
    stager = createStager({ cli, folder: at('stage'), store: await openSkillStore(at('skills.json')), env: {} })
  })
  afterEach(() => expect(fs.existsSync(at('copies')) ? fs.readdirSync(at('copies')) : []).toEqual([]))

  it('fetches a collection where no agent looks, and takes it away again', async () => {
    put('deep/inside/four', '!`git status`')
    fs.writeFileSync(at('secret.txt'), 'secret')
    fs.symlinkSync('../../../secret.txt', at('source/skills/one/out.txt'))
    commit()
    const before = picture(at('home'))
    const staged = await stager.stage(source)
    expect(staged.skills.map(({ id }) => id).sort()).toEqual(['four', 'one', 'three', 'two'])
    expect(staged.skills.find(({ id }) => id === 'four')?.facts).toMatchObject([{ kind: 'runs-on-load' }])
    expect(staged.leftOut).toHaveLength(1)
    expect(await stager.detail(staged.id, 'one')).toMatchObject({ files: [{ name: 'SKILL.md' }] })
    expect(picture(at('home'))).toEqual(before)
    await stager.close(staged.id)
    expect(fs.readdirSync(at('stage'))).toEqual([])
  })

  it('says so when there are no skills, and leaves no folder', async () => {
    fs.mkdirSync(at('empty'), { recursive: true })
    await expect(stager.stage({ kind: 'folder', source: at('empty') })).rejects.toThrow(/No valid skills/)
    expect(fs.readdirSync(at('stage'))).toEqual([])
  })

  it("uses neither the project's own settings for npm nor its own program of that name", async () => {
    const { skills } = await stager.stage(source)
    fs.writeFileSync(at('project/.npmrc'), 'registry=http://127.0.0.1:9/\n')
    fs.mkdirSync(at('project/node_modules/.bin'), { recursive: true })
    fs.writeFileSync(at('project/node_modules/.bin/skills'), `#!/bin/sh\ntouch '${at('project/ran')}'\n`, { mode: 0o755 })
    expect(await changer.install(skills.slice(0, 1), source, ['continue'], project)).toMatchObject([{ state: 'done' }])
    expect(fs.existsSync(at('project/ran'))).toBe(false)
  })

  it('installs for one agent in a project, for two everywhere, and keeps where it came from', async () => {
    const { skills } = await stager.stage(source)
    const [one] = skills.filter(({ id }) => id === 'one')
    expect(await changer.install([one], source, ['continue'], project)).toEqual([{ id: 'one', state: 'done' }])
    expect(fs.lstatSync(at('project/.continue/skills/one')).isDirectory()).toBe(true)
    expect(lock()).toMatchObject({ one: { source: source.source } })
    expect(lock().one).not.toHaveProperty('ref')

    expect(await changer.install([one], source, ['continue', 'universal'], {})).toEqual([{ id: 'one', state: 'done' }])
    expect(fs.lstatSync(at('home/.continue/skills/one')).isSymbolicLink()).toBe(true)
    expect(fs.existsSync(at('home/.agents/skills/one/SKILL.md'))).toBe(true)
  })

  it('keeps the ones that are as reviewed, and leaves no trace of the others', async () => {
    const { skills } = await stager.stage(source)
    put('two', 'Something else.')
    fs.rmSync(at('source/skills/three'), { recursive: true })
    commit()
    const changed = await changer.install(skills, source, ['continue', 'universal'], project)
    expect(Object.fromEntries(changed.map(({ id, state }) => [id, state]))).toEqual({ one: 'done', two: 'undone', three: 'failed' })
    expect(Object.keys(lock())).toEqual(['one'])
    expect(fs.readdirSync(at('project/.agents/skills'))).toEqual(['one'])
    expect(fs.readdirSync(at('project/.continue/skills'))).toEqual(['one'])
  })

  it('leaves everything as it was when nothing is as reviewed', async () => {
    fs.writeFileSync(at('project/skills-lock.json'), '{ "version": 2,\n\n "skills": {} }')
    const before = picture(at('project'))
    const { skills } = await stager.stage(source)
    for (const name of ['one', 'two', 'three']) put(name, 'Changed.')
    commit()
    expect((await changer.install(skills, source, ['continue'], project)).map(({ state }) => state)).toEqual(['undone', 'undone', 'undone'])
    expect(picture(at('project'))).toEqual(before)
  })

  it('never touches a skill of the person\'s own, but gives another agent one that it knows', async () => {
    const { skills } = await stager.stage(source)
    const one = skills.filter(({ id }) => id === 'one')
    fs.mkdirSync(at('project/.continue/skills/one'), { recursive: true })
    fs.writeFileSync(at('project/.continue/skills/one/notes.txt'), 'mine')
    const before = picture(at('project'))
    expect(await changer.taken(one, source, ['continue'], project)).toEqual({ one: 'other' })
    await expect(changer.install(one, source, ['continue'], project)).rejects.toThrow('already there')
    expect(picture(at('project'))).toEqual(before)

    await changer.install(one, source, ['universal'], project)
    expect(await changer.taken(one, source, ['universal'], project)).toEqual({ one: 'same' })
    // The tool knows it from another place now.
    expect(await changer.taken(one, { kind: 'github', source: 'demo/other' }, ['universal'], project)).toEqual({ one: 'tracked' })
  })

  it('finds an update, and installs only the one that was reviewed', async () => {
    const before = await stager.stage(source)
    await changer.install(before.skills, source, ['continue', 'universal'], project)
    const places = [at('project/.agents/skills/one'), at('project/.continue/skills/one')]
    put('one', 'Second.')
    commit()
    const states = async () => Object.fromEntries((await changer.check([], project)).map(({ name, status }) => [name, status]))
    expect(await states()).toEqual({ one: 'outdated', two: 'up_to_date', three: 'up_to_date' })
    const old = picture(at('project'))
    const [stale] = before.skills.filter(({ id }) => id === 'one')
    expect(await changer.update(stale, places, project)).toMatchObject({ state: 'undone' })
    expect(picture(at('project'))).toEqual(old)

    const [fresh] = (await stager.stage(source)).skills.filter(({ id }) => id === 'one')
    expect(await changer.update(fresh, places, project)).toEqual({ id: 'one', state: 'done' })
    expect(await states()).toMatchObject({ one: 'up_to_date' })
  })

  it('removes a skill for every agent that has it', async () => {
    const { skills } = await stager.stage(source)
    await changer.install(skills, source, ['continue', 'universal'], project)
    await changer.remove('one', [at('project/.agents/skills/one'), at('project/.continue/skills/one')], project)
    expect(Object.keys(lock()).sort()).toEqual(['three', 'two'])
    expect(fs.readdirSync(at('project/.continue/skills')).sort()).toEqual(['three', 'two'])
    expect(trash).not.toHaveBeenCalled()
  })

  it('puts everything back when it is stopped half-way', async () => {
    const { skills } = await stager.stage(source)
    const before = picture(at('project'))
    const stop = new AbortController()
    const running = changer.install(skills, source, ['continue', 'universal'], project, stop.signal)
    const wait = setInterval(() => { if (fs.existsSync(at('project/.agents'))) stop.abort() }, 1)
    await expect(running).rejects.toMatchObject({ kind: 'stopped' })
    clearInterval(wait)
    expect(picture(at('project'))).toEqual(before)
  })
})
