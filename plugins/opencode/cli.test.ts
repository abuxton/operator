import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseManifest, parseRecords, type PluginManifest, type SessionRecord } from '../../core/contract'
import { describeAgentContract, describePlatformContract } from '../../core/contract/testkit'
import { createOpenCode } from '.'
import { createCli } from './cli'
import { at, ID, OTHER, THIRD, writer, type Version } from './__fixtures__/sessions'

const DAY = new Date(at(0))
const today = [DAY.getFullYear(), DAY.getMonth() + 1, DAY.getDate()].map((part) => String(part).padStart(2, '0')).join('-')

let root: string
let dir: string
const open: { close(): void }[] = []
const setUp = () => {
  // The temporary folder can be a link, or have a short name. Programs are found in the real one.
  root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'operator-opencode-')))
  dir = path.join(root, 'opencode')
  fs.mkdirSync(dir)
}
const tearDown = () => {
  vi.useRealTimers()
  for (const db of open.splice(0)) db.close()
  fs.rmSync(root, { recursive: true, force: true })
}
/** A database that is written, and closed at the end of the test at the latest. */
const write = (version: Version, options = {}) => {
  const store = writer(dir, version, options)
  open.push(store)
  return store
}

interface Program { pid: number; command: string; folder?: string; startedAt?: string; terminal?: boolean }
const systemWith = (programs: Program[]) => ({
  processes: async () => programs.map(({ pid, command, startedAt = at(-60), terminal = true }) => ({ pid, command, startedAt, terminal })),
  placeOf: async (pid: number) => ({ folder: programs.find((program) => program.pid === pid)?.folder }),
})
const cli = (programs: Program[] = [], over = {}) => createCli({ dir, log: () => {}, system: systemWith(programs), ...over })
const checked = (records: unknown): SessionRecord[] => {
  const { records: good, problems } = parseRecords(records as SessionRecord[])
  expect(problems).toEqual([])
  return good
}
const scan = async (...given: Parameters<typeof cli>) => checked(await cli(...given).scan())
const only = async (...given: Parameters<typeof cli>) => {
  const records = await scan(...given)
  expect(records).toHaveLength(1)
  return records[0]
}
const simple = (version: Version = 2) => write(version).begin(ID).ask(ID, 1, 'Fix the cart').answer(ID, 2, { input: 1000, output: 50 }).busy(ID, 1, 3)

const manifest = () => (parseManifest(JSON.parse(fs.readFileSync(new URL('operator.plugin.json', import.meta.url), 'utf8'))) as { manifest: PluginManifest }).manifest
const contextOf = () => ({ dataDir: root, settings: () => ({ dataDir: dir }), log: () => {}, unreadable: () => {} })

describePlatformContract('opencode', async () => {
  setUp()
  simple().begin(OTHER).ask(OTHER, 2, 'Another').close()
  return { manifest: manifest(), module: createOpenCode(systemWith([])), ctx: contextOf(), expectedIds: [ID, OTHER] }
})

describeAgentContract('opencode', async () => {
  setUp()
  const put = (folder: string) => {
    fs.mkdirSync(path.join(root, folder), { recursive: true })
    fs.writeFileSync(path.join(root, folder, 'SKILL.md'), `---\nname: ${path.basename(folder)}\ndescription: Does it.\n---\nSteps.\n`)
  }
  for (const folder of [
    'agents/config/opencode/skills/own', 'agents/config/opencode/skill/older', 'agents/skills/shared', 'agents/skills/group/deeper', 'agents/skills/shared/inside', 'agents/skills/.hidden/secret',
    'agents/home/.claude/skills/borrowed', 'repo/.opencode/skills/local', 'repo/.agents/skills/team', 'repo/.claude/skills/theirs',
  ]) put(folder)
  fs.mkdirSync(path.join(root, 'repo/.git'))
  fs.mkdirSync(path.join(root, 'repo/src'))
  vi.stubEnv('OPERATOR_AGENTS_DIR', path.join(root, 'agents'))
  return {
    module: createOpenCode(systemWith([])), agentId: 'opencode', dir: root, projectDirs: [path.join(root, 'repo/src')], ctx: contextOf(),
    expectedSkills: ['own', 'older', 'shared', 'deeper', 'borrowed', 'local', 'team', 'theirs'],
  }
})

describe('opencode/cli', () => {
  beforeEach(setUp)
  afterEach(tearDown)

  describe.each([[2, {}], [2, { inline: true }], [1, {}]] as [Version, object][])('from the tables of version %i %o', (version, options) => {
    it('shows a session with its folder, models, prompts, tools, tokens and cost', async () => {
      const edit = version === 2
        ? { name: 'edit', input: { path: '/home/dev/shop/cart.ts' }, metadata: { files: [{ file: 'cart.ts' }] } }
        : { name: 'edit', input: { filePath: '/home/dev/shop/cart.ts' } }
      write(version, options).begin(ID).ask(ID, 1, 'Fix the cart')
        .answer(ID, 3, { input: 1000, output: 50, reasoning: 5, read: 200, written: 10, cost: 0.5, finish: 'tool-calls', tools: [edit, { name: 'write', input: { path: 'no.ts' }, status: 'error' }, { name: 'skill', input: version === 2 ? { id: 'review' } : { name: 'review' } }] })
        .answer(ID, 4, { input: 100, output: 7, cost: 0.25 })
        .ask(ID, 10, 'Now test it').answer(ID, 12, { model: 'acme-mini', input: 300, output: 20 }).busy(ID, 10, 12).close()
      const session = await only()
      expect(session).toMatchObject({
        nativeId: ID, title: 'Cart fixes', cwd: '/home/dev/shop', kind: 'coding', createdAt: at(0), updatedAt: at(12), status: 'ended',
        lastPrompt: 'Now test it', promptCount: 2, toolsUsed: ['edit', 'write', 'skill'], models: ['acme-9', 'acme-mini'], agentVersion: version === 2 ? '2.7.0' : '1.19.6',
        continueCommand: `opencode --session ${ID}`, context: { initial: 1265, peak: 1265, estimated: false },
        usage: {
          totalCostUSD: 0.75, inputTokens: 1400, outputTokens: 82, cacheReadTokens: 200, cacheCreationTokens: 10,
          byModel: [{ model: 'acme-9', costUSD: 0.75, inputTokens: 1100, outputTokens: 62 }, { model: 'acme-mini', inputTokens: 300, outputTokens: 20 }],
        },
        daily: [{ date: today, inputTokens: 1610, outputTokens: 82 }],
        threads: [{ id: 'tools', count: 3 }, { id: 'files', count: 1 }, { id: 'skill:review', count: 1 }],
      })
      expect(await cli().detail(ID)).toMatchObject({
        userMessages: [{ content: 'Fix the cart', timestamp: at(1) }, { content: 'Now test it', timestamp: at(10) }], filesModified: ['cart.ts'],
        tokenHistory: [{ timestamp: at(3), tokens: 1265 }, { timestamp: at(4), tokens: 107 }, { timestamp: at(12), tokens: 320 }],
      })
    })

    it('shows subagents inside the session that started them, and adds their tokens there', async () => {
      write(version, options).begin(ID).ask(ID, 1, 'Go').answer(ID, 2, { input: 100, output: 10 })
        .begin(OTHER, { parent: ID, agent: 'explore', title: 'Look around', created: 2 }).ask(OTHER, 2, 'Look').answer(OTHER, 5, { model: 'acme-mini', input: 1000, output: 5, tools: [{ name: 'grep' }] })
        .begin(THIRD, { parent: OTHER, agent: 'general', created: 3 }).ask(THIRD, 3, 'Look more').answer(THIRD, 4, { input: 1, output: 1 }).close()
      const session = await only()
      expect(session).toMatchObject({ promptCount: 1, updatedAt: at(5), agentTypes: ['explore', 'general'], usage: { inputTokens: 1101, outputTokens: 16 } })
      expect(session.threads!.filter(({ kind }) => kind === 'subagent')).toMatchObject([{ id: OTHER, label: 'explore', running: false }, { id: THIRD, label: 'general' }])
      expect((await cli().detail(ID))!.subagents).toMatchObject([
        { agentId: OTHER, type: 'explore', description: 'Look around', model: 'acme-mini', peakTokens: 1005, outputTokens: 5, toolCalls: 1 }, { agentId: THIRD },
      ])
    })

    it('leaves out what a fork copied from the session it came from', async () => {
      const store = write(version, options).begin(ID, { created: 100, title: 'Cart fixes (fork #1)' }).ask(ID, 1, 'Old').answer(ID, 2, { input: 5000, output: 500, tools: [{ name: 'grep' }] })
      store.db.exec(`UPDATE ${version === 2 ? 'session_v2' : 'session'} SET tokens_input = 0, tokens_output = 0`)
      store.ask(ID, 101, 'New').answer(ID, 102, { input: 70, output: 7 }).close()
      expect(await only()).toMatchObject({ promptCount: 1, lastPrompt: 'New', toolsUsed: [], usage: { inputTokens: 70, outputTokens: 7 } })
      expect((await cli().detail(ID))!.userMessages).toHaveLength(1)
    })

    it('gives each compaction, which isn\'t a prompt', async () => {
      write(version, options).begin(ID).ask(ID, 1, 'Go').answer(ID, 2, { input: 9000 }).compact(ID, 3).answer(ID, 4, { input: 500 }).compact(ID, 5, { auto: false, summary: 'Again.' }).close()
      expect((await only()).promptCount).toBe(1)
      expect((await cli().detail(ID))!.compactions).toMatchObject([{ timestamp: at(3), forced: false, summary: 'Shop work so far.' }, { timestamp: at(5), forced: true, summary: 'Again.' }])
    })

    it('says what it is doing, and waits only for a question', async () => {
      const now = async (...tools: { name: string; status?: 'running' }[]) => {
        fs.rmSync(path.join(dir, 'opencode.db'), { force: true })
        write(version, options).begin(ID).ask(ID, 1, 'Go').answer(ID, 2, { done: false, tools }).busy(ID, 1).close()
        const { status, turn, doing } = await only([{ pid: 8, command: '/opt/opencode serve --service', terminal: false }])
        expect(status).toBe('running')
        return [turn, doing]
      }
      vi.useFakeTimers({ now: Date.parse(at(20 * 60)), toFake: ['Date'] })
      expect(await now()).toEqual(['working', 'thinking'])
      expect(await now({ name: version === 2 ? 'shell' : 'bash', status: 'running' })).toEqual(['working', 'running'])
      expect(await now({ name: 'edit', status: 'running' })).toEqual(['working', 'editing'])
      expect(await now({ name: 'read' }, { name: 'grep', status: 'running' })).toEqual(['working', 'reading'])
      expect(await now({ name: version === 2 ? 'subagent' : 'task', status: 'running' })).toEqual(['working', 'helpers'])
      expect(await now({ name: 'docs_lookup', status: 'running' })).toEqual(['working', 'tool'])
      expect(await now({ name: 'read' })).toEqual(['working', 'thinking'])
      expect(await now({ name: 'question', status: 'running' })).toEqual(['waiting', undefined])
      expect(await now({ name: 'question' })).toEqual(['working', 'thinking'])
    })
  })

  it('shows a session that version 2 took over once, as version 2 has it', async () => {
    simple(1).close()
    const { DatabaseSync } = process.getBuiltinModule('node:sqlite')
    const other = path.join(root, 'other')
    fs.mkdirSync(other)
    writer(other, 2).begin(ID, { title: 'Newer name' }).ask(ID, 1, 'Fix the cart').close()
    const db = new DatabaseSync(path.join(dir, 'opencode.db'))
    db.exec(`ATTACH '${path.join(other, 'opencode.db').replaceAll("'", "''")}' AS other;
      CREATE TABLE session_v2 AS SELECT * FROM other.session_v2; CREATE TABLE session_message AS SELECT * FROM other.session_message; CREATE TABLE session_part AS SELECT * FROM other.session_part;`)
    db.close()
    expect((await only()).title).toBe('Newer name')
  })

  it('shows the prompt in place of the name that a new session begins with', async () => {
    write(1).begin(ID, { title: 'New session - 2026-12-20T12:00:00.000Z' }).ask(ID, 1, 'Fix the cart').close()
    expect(await only()).toMatchObject({ title: undefined, lastPrompt: 'Fix the cart' })
  })

  it('leaves out a session where nothing was asked, and marks an archived one', async () => {
    write(2).begin(OTHER).begin(ID, { archived: 9 }).ask(ID, 1, 'Go').close()
    expect(await only()).toMatchObject({ nativeId: ID, badges: ['ARCHIVED'] })
  })

  it('reads the database of a test version too', async () => {
    simple().close()
    write(2, { name: 'opencode-next.db' }).begin(OTHER).ask(OTHER, 1, 'Go').close()
    expect((await scan()).map(({ nativeId }) => nativeId).sort()).toEqual([ID, OTHER])
  })

  it('leaves out the cost when OpenCode knows none', async () => {
    simple().close()
    expect((await only()).usage!.totalCostUSD).toBeUndefined()
  })

  describe('whether it runs', () => {
    const HALF_AN_HOUR = 30 * 60
    const here = (over: Partial<Program> = {}): Program[] => [{ pid: 7, command: 'opencode', folder: root, ...over }]
    const server = (startedAt = at(-60)): Program[] => [{ pid: 8, command: '/opt/opencode serve --service', terminal: false, folder: root, startedAt }]
    beforeEach(() => { vi.useFakeTimers({ now: Date.parse(at(HALF_AN_HOUR)), toFake: ['Date'] }) })

    it('runs while an OpenCode in its folder has been open since before it was last used', async () => {
      write(2).begin(ID, { folder: root }).ask(ID, 1, 'Go').answer(ID, 2).busy(ID, 1, 2).close()
      expect(await only(here())).toMatchObject({ status: 'running', turn: 'ready', where: 'terminal' })
      expect((await only(here({ startedAt: at(60) }))).status).toBe('ended')
      expect((await only(here({ folder: dir }))).status).toBe('ended')
      for (const command of [`node ${root}/opencode`, '/usr/bin/vim /src/opencode', '/usr/bin/node /opt/bin/opencode']) expect((await only(here({ command }))).status).toBe('ended')
      expect((await only()).status).toBe('ended')
    })

    it('doesn\'t run because of the server alone, which stays after the terminal is closed', async () => {
      write(2).begin(ID, { folder: root }).ask(ID, 1, 'Go').answer(ID, 2).busy(ID, 1, 2).close()
      expect((await only(server())).status).toBe('ended')
    })

    it('runs when the command names it, although nothing was asked since', async () => {
      simple().close()
      for (const command of [`/opt/bin/opencode --session ${ID}`, `opencode -s ${ID}`, `opencode --session=${ID}`]) expect((await only(here({ startedAt: at(900), command }))).status).toBe('running')
    })

    it('runs while its turn is open in an OpenCode that was there when it began', async () => {
      write(2).begin(ID).ask(ID, 1, 'Go').answer(ID, 2, { done: false }).busy(ID, 1).close()
      expect(await only(server())).toMatchObject({ status: 'running', turn: 'working' })
      // A crash leaves the turn open for ever.
      expect((await only(server(at(60)))).status).toBe('ended')
      expect(await only(here({ startedAt: at(60), command: `opencode -s ${ID}` }))).toMatchObject({ status: 'running', turn: 'ready' })
    })

    it('works between two steps of version 1, and not after one that was stopped', async () => {
      const store = write(1).begin(ID).ask(ID, 1, 'Go').answer(ID, 2, { finish: 'tool-calls' })
      store.close()
      expect(await only(server())).toMatchObject({ turn: 'working' })
      fs.rmSync(path.join(dir, 'opencode.db'))
      write(1).begin(ID).ask(ID, 1, 'Go').answer(ID, 2, { done: false, error: true }).close()
      expect((await only(server())).status).toBe('ended')
    })

    it('works and waits with its subagents', async () => {
      const store = write(2).begin(ID).ask(ID, 1, 'Go').answer(ID, 2).busy(ID, 1, 2).begin(OTHER, { parent: ID, created: 2 }).ask(OTHER, 2, 'Look').answer(OTHER, 3, { done: false }).busy(OTHER, 2)
      const session = await only(server())
      expect(session).toMatchObject({ status: 'running', turn: 'working', doing: 'helpers' })
      expect(session.threads!.find(({ id }) => id === OTHER)).toMatchObject({ running: true })
      store.answer(OTHER, 4, { done: false, tools: [{ name: 'question', status: 'running' }] })
      expect(await only(server())).toMatchObject({ turn: 'waiting' })
    })

    it('is idle for ten minutes after the last thing that happened', async () => {
      simple().close()
      vi.setSystemTime(Date.parse(at(300)))
      const session = await only()
      expect(session.status).toBe('idle')
      expect(session.turn).toBeUndefined()
    })

    it('still lists sessions when the running programs can\'t be', async () => {
      simple().close()
      expect((await only([], { system: { ...systemWith([]), processes: async () => { throw new Error('no') } } })).status).toBe('ended')
    })
  })

  describe('the database', () => {
    it('leaves no file behind when nobody has it open', async () => {
      const store = write(2)
      store.db.exec('PRAGMA journal_mode = WAL')
      store.begin(ID).ask(ID, 1, 'Go').close()
      expect(fs.readdirSync(dir)).toEqual(['opencode.db'])
      const before = fs.readFileSync(path.join(dir, 'opencode.db'))
      await scan()
      await cli().detail(ID)
      expect(fs.readdirSync(dir)).toEqual(['opencode.db'])
      expect(fs.readFileSync(path.join(dir, 'opencode.db')).equals(before)).toBe(true)
    })

    it('sees at once what an open OpenCode writes', async () => {
      const store = write(2)
      store.db.exec('PRAGMA journal_mode = WAL')
      store.begin(ID).ask(ID, 1, 'Go')
      const platform = cli()
      expect(await platform.scan()).toMatchObject([{ promptCount: 1 }])
      store.ask(ID, 5, 'And this')
      expect(await platform.scan()).toMatchObject([{ promptCount: 2, lastPrompt: 'And this' }])
      store.close()
      expect(await platform.scan()).toMatchObject([{ promptCount: 2 }])
    })

    it('reads a session again only when it changed', async () => {
      const store = simple().begin(OTHER).ask(OTHER, 1, 'Another')
      const platform = cli()
      await platform.scan()
      // Without a new time for the session, nobody has to look.
      store.db.prepare('DELETE FROM session_message WHERE session_id = ?').run(OTHER)
      store.ask(ID, 9, 'More')
      const found = await platform.scan()
      expect(found.find(({ nativeId }) => nativeId === OTHER)).toMatchObject({ promptCount: 1 })
      expect(found.find(({ nativeId }) => nativeId === ID)).toMatchObject({ promptCount: 2 })
    })

    it('counts a session that it can\'t read, and shows the others', async () => {
      const counts: number[] = []
      const store = simple().begin(OTHER).ask(OTHER, 1, 'Go')
      store.db.prepare('UPDATE session_message SET data = ? WHERE session_id = ?').run('{half', OTHER)
      store.close()
      expect(await cli([], { unreadable: (count: number) => counts.push(count) }).scan()).toMatchObject([{ nativeId: ID }])
      expect(counts).toEqual([1])
    })

    it('says when its form is unknown', async () => {
      const store = write(2)
      store.db.exec('ALTER TABLE session_v2 RENAME TO session_v9')
      store.close()
      await expect(cli().scan()).rejects.toMatchObject({ problem: 'unreadable' })
      fs.writeFileSync(path.join(dir, 'opencode.db'), 'not a database, and long enough to be taken for one'.repeat(40))
      await expect(cli().scan()).rejects.toMatchObject({ problem: 'unreadable' })
    })
  })

  it('cuts a long last prompt, and has it whole in the detail', async () => {
    write(2).begin(ID).ask(ID, 1, 'x'.repeat(5000)).close()
    expect((await only()).lastPrompt).toHaveLength(2001)
    expect((await cli().detail(ID))!.userMessages[0].content).toHaveLength(5000)
    for (const other of [OTHER, '../x']) expect(await cli().detail(other)).toBeNull()
  })

  it('names another data folder in the command, unless it can\'t be pasted safely', async () => {
    simple().close()
    const command = async (home: string, platform = 'darwin') => (await only([], { home, platform })).continueCommand
    expect(await command('/data/it\'s/opencode')).toBe(`XDG_DATA_HOME='/data/it'\\''s' opencode --session ${ID}`)
    expect(await command('/data/a\nb/opencode')).toBeUndefined()
    // OpenCode always adds its own name to the folder it is given.
    expect(await command('/data/copy')).toBeUndefined()
  })

  it('says what is missing', async () => {
    expect(await cli().detect()).toMatchObject({ available: false, problem: 'no-data' })
    expect(await createCli({ dir: path.join(root, 'none'), log: () => {}, system: systemWith([]) }).detect()).toMatchObject({ problem: 'not-installed' })
    simple().close()
    expect(await cli().detect()).toEqual({ available: true })
  })

  it('shows only the folder that a session works in', async () => {
    simple().close()
    expect(await cli().revealRoots(ID)).toEqual(['/home/dev/shop'])
    expect(await cli().revealRoots('../x')).toEqual([])
  })
})
