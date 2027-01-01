import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseManifest, parseRecords, type PluginManifest } from '../../core/contract'
import { describePlatformContract } from '../../core/contract/testkit'
import type { Place, Process } from '../../core/process-watch'
import { createApple } from '.'
import { chatIn, createFm, idOf } from './fm'

const FIXTURES = path.join(import.meta.dirname, '__fixtures__')
const BOAT = 'names-for-a-boat'
const SECRET = 'my private question'
const at = (clock: string) => Date.parse(`2027-01-01T${clock}:00.000Z`)
const iso = (clock: string) => new Date(at(clock)).toISOString()

let root: string
let dir: string
let dataDir: string
let open: Process[]
let places: Record<number, Place>
const system = () => ({ processes: vi.fn(async () => open), placeOf: vi.fn(async (pid: number): Promise<Place> => places[pid] ?? {}) })

const setUp = () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'operator-fm-'))
  dir = path.join(root, 'fm')
  dataDir = path.join(root, 'own')
  fs.cpSync(FIXTURES, dir, { recursive: true })
  for (const name of fs.readdirSync(path.join(dir, 'sessions'))) changed(name.slice(0, -5), '09:00')
  open = []
  places = {}
}
const fileOf = (name: string) => path.join(dir, 'sessions', `${name}.json`)
function changed(name: string, clock: string) { fs.utimesSync(fileOf(name), new Date(at(clock)), new Date(at(clock))) }
/** Writes a chat the way fm might: a new file in place of the old one. */
function write(name: string, clock: string, content: string | object = chat('hello')) {
  fs.writeFileSync(`${fileOf(name)}.new`, typeof content === 'string' ? content : JSON.stringify(content))
  fs.renameSync(`${fileOf(name)}.new`, fileOf(name))
  changed(name, clock)
}
const chat = (...prompts: string[]) => ({
  modelName: 'system',
  transcript: { transcript: { entries: prompts.map((text, i) => ({ id: `${i}`, role: 'user', contents: [{ id: `${i}-1`, type: 'text', text }] })) } },
})
/** Opens a chat in a terminal. */
function start(pid: number, clock: string, args = '', folder = `/home/dev/project-${pid}`) {
  open.push({ pid, startedAt: iso(clock), terminal: true, command: `fm chat${args}` })
  places[pid] = { folder, atTerminal: true }
}
const fm = (over = {}) => createFm({ dir, dataDir, resumable: true, log: () => {}, unreadable: () => {}, system: system(), ...over })
const byTitle = async (platform = fm()) => {
  const { records, problems } = parseRecords(await platform.scan())
  expect(problems).toEqual([])
  return Object.fromEntries(records.map((record) => [record.title!, record]))
}
const saved = () => fs.readdirSync(dataDir).map((file) => fs.readFileSync(path.join(dataDir, file), 'utf8')).join()

describePlatformContract('apple', async () => {
  setUp()
  const parsed = parseManifest(JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'operator.plugin.json'), 'utf8')))
  return {
    manifest: (parsed as { manifest: PluginManifest }).manifest,
    module: createApple(system()),
    ctx: { dataDir, settings: () => ({ dataDir: dir }), log: () => {}, unreadable: () => {} },
    expectedIds: [BOAT, idOf('tea for two')],
  }
})

describe('chatIn', () => {
  it('knows an open chat, and the saved one it was told to resume', () => {
    expect(chatIn('fm chat --continue --model system')).toEqual({ continues: true })
    for (const command of ['fm chat', '/usr/bin/fm chat --model system']) expect(chatIn(command), command).toEqual({})
    for (const args of ['--resume boat', '--resume=boat', '-r boat', '--model pcc --resume boat']) {
      expect(chatIn(`fm chat ${args}`), args).toEqual({ resumed: 'boat' })
    }
  })

  it('takes nothing from instructions', () => {
    for (const flag of ['-i', '--instructions', '--instructions=']) expect(chatIn(`fm chat ${flag} say --resume boat --continue`)).toEqual({})
  })

  it('takes nothing else for a chat', () => {
    for (const command of ['fm', 'fm respond hello', 'fm serve', `fm respond fm chat ${SECRET}`, 'fm chatter', 'my-fm chat', 'grep fm chat', 'fm chat --help', 'fm chat -h', 'vim /home/dev/fm chat']) {
      expect(chatIn(command), command).toBeUndefined()
    }
  })
})

describe('apple/fm', () => {
  beforeEach(setUp)
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  it('describes a saved chat, without calling its instructions a prompt', async () => {
    expect((await byTitle())[BOAT]).toEqual({
      nativeId: BOAT, title: BOAT, createdAt: iso('09:00'), updatedAt: iso('09:00'), status: 'ended', kind: 'chat',
      promptCount: 2, lastPrompt: 'Which is the easiest to paint on a hull?', models: ['system'],
      toolsUsed: [], agentTypes: [], contextMissing: 'not-recorded', badges: ['CLI'], where: 'terminal', continueCommand: `fm chat --resume ${BOAT}`,
    })
    expect(await fm().detail(BOAT)).toEqual({
      userMessages: [{ content: 'Suggest three names for a small red boat.', model: 'system' }, { content: 'Which is the easiest to paint on a hull?', model: 'system' }],
      tokenHistory: [], compactions: [], filesModified: [],
    })
  })

  it('shows a chat with a name that is not safe to paste, without a command', async () => {
    const names = ['x; rm -rf ~', '--help', 'café']
    for (const name of names) write(name, '09:00')
    const platform = fm()
    const found = await byTitle(platform)
    for (const name of names) {
      expect(found[name].continueCommand, name).toBeUndefined()
      expect((await platform.detail(found[name].nativeId))?.userMessages, name).toHaveLength(1)
    }
    expect(await platform.detail('../../secret')).toBeNull()
  })

  it('offers no command for a copy in another folder, where fm would not find it', async () => {
    expect((await byTitle(fm({ resumable: false })))[BOAT].continueCommand).toBeUndefined()
  })

  it('keeps when a chat began as its file is written again, also after a restart', async () => {
    await byTitle()
    write(BOAT, '11:00', chat('one', 'two', 'three'))
    const found = await byTitle()
    expect(Object.keys(found)).toHaveLength(2)
    expect(found[BOAT]).toMatchObject({ createdAt: iso('09:00'), updatedAt: iso('11:00'), promptCount: 3 })
  })

  it('forgets when a chat began once it is deleted', async () => {
    await byTitle()
    fs.rmSync(fileOf(BOAT))
    await byTitle()
    write(BOAT, '11:00')
    expect((await byTitle())[BOAT].createdAt).toBe(iso('11:00'))
  })

  it('shows the last good version of a file that is half written', async () => {
    const unreadable = vi.fn()
    const platform = fm({ unreadable })
    const before = await byTitle(platform)
    write(BOAT, '11:00', '{"modelName":"system","transcr')
    expect(await byTitle(platform)).toEqual(before)
    expect(unreadable).toHaveBeenLastCalledWith(0)
    write(BOAT, '11:01', chat('one'))
    expect((await byTitle(platform))[BOAT]).toMatchObject({ promptCount: 1, updatedAt: iso('11:01') })
  })

  it('ignores what it does not know in a file, and counts a file of another form', async () => {
    const [log, unreadable] = [vi.fn(), vi.fn()]
    const newer = chat('hello')
    const entries = [...newer.transcript.transcript.entries, { id: 'x', role: 'toolCalls', calls: [] }, { id: 'y', role: 'user', contents: [{ type: 'image' }, { type: 'text', text: 'And this?' }] }]
    write('newer', '09:00', { ...newer, form: 2, transcript: { version: 2, transcript: { entries } } })
    write('other', '09:00', { messages: [SECRET] })
    write('broken', '09:00', SECRET)
    const found = await byTitle(fm({ log, unreadable }))
    expect(found.newer).toMatchObject({ promptCount: 2, lastPrompt: 'And this?' })
    expect(Object.keys(found)).toHaveLength(3)
    expect(unreadable).toHaveBeenLastCalledWith(2)
    expect(JSON.stringify(log.mock.calls)).toContain('other.json')
    expect(JSON.stringify(log.mock.calls)).not.toContain('private')
  })

  it('says so when it knows none of the files', async () => {
    for (const name of [BOAT, 'tea for two']) write(name, '09:00', '{"form":"new"}')
    await expect(fm().scan()).rejects.toMatchObject({ problem: 'unreadable' })
  })

  it('keeps no name, prompt or argument in its own folder', async () => {
    write('private-title', '10:30', chat(SECRET))
    start(1, '10:00', ` -i ${SECRET}`)
    const log = vi.fn()
    await byTitle(fm({ log }))
    expect(saved()).toContain('/home/dev/project-1')
    expect(saved() + JSON.stringify(log.mock.calls)).not.toContain('private')
  })

  it("changes nothing in fm's folder", async () => {
    const look = () => fs.readdirSync(dir, { recursive: true, encoding: 'utf8' }).map((name) => [name, fs.statSync(path.join(dir, name)).mtimeMs])
    const before = look()
    start(1, '08:00')
    await byTitle()
    expect(look()).toEqual(before)
  })

  describe('with fm open', () => {
    it('gives the only open chat that changed since it started its folder, and keeps that', async () => {
      const platform = fm()
      start(1, '10:00')
      write(BOAT, '10:05')
      expect((await byTitle(platform))[BOAT]).toMatchObject({ status: 'running', cwd: '/home/dev/project-1' })
      expect(await platform.revealRoots(BOAT)).toEqual(['/home/dev/project-1'])
      open = []
      const after = fm()
      expect((await byTitle(after))[BOAT]).toMatchObject({ status: 'ended', cwd: '/home/dev/project-1' })
      expect(await after.revealRoots(BOAT)).toEqual(['/home/dev/project-1'])
      expect(await after.revealRoots('no-such-chat')).toEqual([])
    })

    it('guesses no folder when two are open, or two changed', async () => {
      start(1, '10:00')
      start(2, '10:01')
      write('a', '10:05')
      write('b', '10:06')
      const two = await byTitle()
      expect([two.a, two.b].map(({ status, cwd }) => [status, cwd])).toEqual([['running', undefined], ['running', undefined]])
      open.pop()
      const one = await byTitle()
      expect([one.a, one.b].map(({ status, cwd }) => [status, cwd])).toEqual([['ended', undefined], ['running', undefined]])
    })

    it('knows a resumed chat from its command, before it has changed and with others open', async () => {
      start(1, '10:00', ` --resume ${BOAT}`)
      start(2, '10:01')
      write('a', '10:05')
      const found = await byTitle()
      expect(found[BOAT]).toMatchObject({ status: 'running', cwd: '/home/dev/project-1', updatedAt: iso('09:00') })
      expect(found.a).toMatchObject({ status: 'running' })
      expect(found.a.cwd).toBeUndefined()
      expect(Object.keys(found)).toHaveLength(3)
    })

    it('takes --continue for the chat that changed last, and gives it its folder once it has answered', async () => {
      const platform = fm()
      changed(BOAT, '09:30')
      start(1, '10:00', ' --continue')
      const before = await byTitle(platform)
      expect(Object.keys(before)).toHaveLength(2)
      expect(before[BOAT].status).toBe('running')
      expect(before[BOAT].cwd).toBeUndefined()
      expect(before['tea for two'].status).toBe('ended')
      // What changes is what is open, if fm meant another one.
      changed('tea for two', '10:05')
      const after = await byTitle(platform)
      expect(after['tea for two']).toMatchObject({ status: 'running', cwd: '/home/dev/project-1' })
      expect(after[BOAT].status).toBe('ended')
    })

    it('shows no extra chat when --continue opens one that is open already', async () => {
      start(1, '10:00')
      write('a', '10:05')
      start(2, '10:10', ' --continue')
      const found = await byTitle()
      expect(Object.values(found).filter(({ status }) => status === 'running').map(({ title }) => title)).toEqual(['a'])
    })

    it('shows an open chat that has saved nothing yet, until its file is there', async () => {
      const platform = fm()
      start(7, '10:00')
      const found = await byTitle(platform)
      expect(found['Open fm chat']).toEqual({
        nativeId: `run-7-${at('10:00') / 1000}`, title: 'Open fm chat', cwd: '/home/dev/project-7', createdAt: iso('10:00'), updatedAt: iso('10:00'),
        status: 'running', kind: 'chat', promptCount: 0, models: [], toolsUsed: [], agentTypes: [], contextMissing: 'not-recorded', badges: ['CLI'], where: 'terminal',
      })
      const id = found['Open fm chat'].nativeId
      expect(await platform.detail(id)).toMatchObject({ userMessages: [] })
      expect(await platform.revealRoots(id)).toEqual(['/home/dev/project-7'])
      write('a', '10:05')
      expect(Object.keys(await byTitle(platform)).sort()).toEqual(['a', BOAT, 'tea for two'])
      expect(await platform.detail(id)).toBeNull()
    })

    it('leaves out one that is not at a terminal, and asks where each is once', async () => {
      const given = system()
      const platform = fm({ system: given })
      start(1, '10:00')
      places[1] = { folder: '/x', atTerminal: false }
      open.push({ pid: 2, startedAt: iso('10:00'), terminal: false, command: 'fm chat' })
      await byTitle(platform)
      expect(Object.keys(await byTitle(platform))).toHaveLength(2)
      expect(given.placeOf).toHaveBeenCalledTimes(1)
    })

    it('still shows the chats when the running programs cannot be listed, and says once that it does not know', async () => {
      const [given, log] = [system(), vi.fn()]
      given.processes.mockRejectedValue(new Error('no'))
      const platform = fm({ system: given, log })
      await byTitle(platform)
      expect((await byTitle(platform))[BOAT].status).toBe('unknown')
      expect(log).toHaveBeenCalledTimes(1)
    })
  })

  it('says what is missing', async () => {
    expect(await fm().detect()).toEqual({ available: true })
    for (const name of [BOAT, 'tea for two']) fs.rmSync(fileOf(name))
    expect(await fm().detect()).toMatchObject({ available: false, problem: 'no-data' })
    fs.rmSync(path.join(dir, 'sessions'), { recursive: true })
    expect(await fm().detect()).toMatchObject({ available: false, problem: 'no-data' })
    const gone = path.join(root, 'nowhere')
    expect(await fm({ dir: gone }).detect()).toEqual({ available: false, problem: 'not-installed', reason: `It looked in ${gone}` })
  })
})
