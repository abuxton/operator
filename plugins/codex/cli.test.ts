import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseManifest, parseRecords, type PluginManifest, type SessionRecord } from '../../core/contract'
import { describeAgentContract, describePlatformContract } from '../../core/contract/testkit'
import { createCodex } from '.'
import { createCli } from './cli'
import { answer, asked, at, begun, call, compacted, counted, done, event, ID, item, OTHER, THIRD, turn, used, write } from './__fixtures__/sessions'

const MINUTE = 60_000
const DAY = new Date(at(0))
const today = [DAY.getFullYear(), DAY.getMonth() + 1, DAY.getDate()].map((part) => String(part).padStart(2, '0')).join('-')

let root: string
let dir: string
const setUp = () => {
  // The temporary folder can be a link, or have a short name. Programs are found in the real one.
  root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'operator-codex-')))
  dir = path.join(root, 'codex')
  fs.mkdirSync(dir)
}
const tearDown = () => {
  vi.useRealTimers()
  fs.rmSync(root, { recursive: true, force: true })
}
const age = (file: string, ms: number) => fs.utimesSync(file, new Date(Date.now() - ms), new Date(Date.now() - ms))

interface Program { pid: number; command: string; folder?: string; startedAt?: string; terminal?: boolean }
const systemWith = (programs: Program[]) => ({
  processes: async () => programs.map(({ pid, command, startedAt = at(-60), terminal = true }) => ({ pid, command, startedAt, terminal })),
  placeOf: async (pid: number) => ({ folder: programs.find((program) => program.pid === pid)?.folder }),
})
const cli = (programs: Program[] = [], over = {}) => createCli({ dir, log: () => {}, system: systemWith(programs), ...over })
const scan = async (programs: Program[] = [], over = {}): Promise<SessionRecord[]> => {
  const { records, problems } = parseRecords(await cli(programs, over).scan())
  expect(problems).toEqual([])
  return records
}
const only = async (...given: Parameters<typeof scan>) => {
  const records = await scan(...given)
  expect(records).toHaveLength(1)
  return records[0]
}
const simple = () => [begun(), ...turn(1), asked(2, 'Fix the cart'), counted(5, [1000, 200, 50], [1000, 200, 50]), event(6, 'task_complete')]

const manifest = () => (parseManifest(JSON.parse(fs.readFileSync(new URL('operator.plugin.json', import.meta.url), 'utf8'))) as { manifest: PluginManifest }).manifest
const contextOf = () => ({ dataDir: root, settings: () => ({ dataDir: dir }), log: () => {}, unreadable: () => {} })

describePlatformContract('codex', async () => {
  setUp()
  write(dir, simple())
  write(dir, [begun(OTHER), ...turn(1), asked(2, 'Another')], { id: OTHER })
  return { manifest: manifest(), module: createCodex(systemWith([])), ctx: contextOf(), expectedIds: [ID, OTHER] }
})

describeAgentContract('codex', async () => {
  setUp()
  const put = (folder: string) => {
    fs.mkdirSync(path.join(root, folder), { recursive: true })
    fs.writeFileSync(path.join(root, folder, 'SKILL.md'), `---\nname: ${path.basename(folder)}\ndescription: Does it.\n---\nSteps.\n`)
  }
  for (const folder of ['codex/skills/own', 'codex/skills/.system/built-in', 'agents/skills/shared', 'agents/skills/group/deeper', 'repo/.agents/skills/local', 'repo/.codex/skills/older']) put(folder)
  fs.mkdirSync(path.join(root, 'repo/.git'))
  fs.mkdirSync(path.join(root, 'repo/src'))
  vi.stubEnv('OPERATOR_AGENTS_DIR', path.join(root, 'agents'))
  return {
    module: createCodex(systemWith([])), agentId: 'codex', dir: root, projectDirs: [path.join(root, 'repo/src')], ctx: contextOf(),
    expectedSkills: ['own', 'shared', 'deeper', 'local', 'older'],
  }
})

describe('codex/cli', () => {
  beforeEach(setUp)
  afterEach(tearDown)

  it('shows a session with its folder, branch, model, prompts and tools', async () => {
    write(dir, [
      begun(), ...turn(1), asked(2, 'Fix the cart'), call(3, 'exec_command'), answer(4, 'c3'),
      call(5, 'lookup', 'm', { namespace: 'mcp__docs' }), answer(6, 'm'), item(7, 'custom_tool_call', { name: 'apply_patch', call_id: 'p', input: '' }),
      item(8, 'custom_tool_call_output', { call_id: 'p', output: '' }), event(8, 'patch_apply_end', { success: true, changes: { '/home/dev/shop/cart.ts': {} } }),
      event(9, 'task_complete'), ...turn(10, 'gpt-9-mini'), asked(11, 'Now test it'), event(12, 'task_complete'),
    ])
    expect(await only()).toMatchObject({
      nativeId: ID, cwd: '/home/dev/shop', repository: 'acme/shop', branch: 'feature/cart', where: 'terminal', badges: ['CLI'], kind: 'coding',
      createdAt: at(0), lastPrompt: 'Now test it', promptCount: 2, toolsUsed: ['exec_command', 'mcp__docs__lookup', 'apply_patch'],
      models: ['gpt-9-codex', 'gpt-9-mini'], agentVersion: '0.180.0', continueCommand: `codex resume ${ID}`,
      threads: [{ id: 'tools', count: 3 }, { id: 'files', count: 1 }],
    })
  })

  it('reads the newer form, where what happened is an item', async () => {
    write(dir, [
      begun(ID, { history_mode: 'paginated' }), ...turn(1),
      done(2, 'UserMessage', { content: [{ type: 'text', text: 'Fix the cart' }, { type: 'skill', name: 'review', path: '/s/SKILL.md' }] }),
      item(3, 'custom_tool_call', { name: 'exec', call_id: 'x' }), done(4, 'McpToolCall', { server: 'docs', tool: 'lookup' }),
      done(5, 'FileChange', { status: 'completed', changes: { 'cart.ts': {} } }), done(6, 'FileChange', { status: 'declined', changes: { 'no.ts': {} } }), event(7, 'task_complete'),
    ])
    expect(await only()).toMatchObject({
      lastPrompt: 'Fix the cart', promptCount: 1, toolsUsed: ['exec', 'mcp__docs__lookup'],
      threads: [{ id: 'tools', count: 1 }, { id: 'files', count: 1 }, { id: 'skill:review', count: 1 }],
    })
    expect((await cli().detail(ID))!.filesModified).toEqual(['cart.ts'])
  })

  it('says the same of a session that grows as of one that it reads from the beginning', async () => {
    const lines = [
      begun(), ...turn(1), asked(2, 'Fix the cart'), call(3, 'exec_command'), answer(4, 'c3'), counted(5, [1000, 200, 50], [1000, 200, 50]), call(6, 'request_user_input', 'q'), answer(7, 'q'),
      event(8, 'patch_apply_end', { success: true, changes: { 'cart.ts': {} } }), event(9, 'task_complete'), ...turn(10), { timestamp: at(11), type: 'compacted', payload: { message: 'Shop work.' } },
      counted(12, [1500, 300, 70], [500, 100, 20]), event(13, 'task_complete'), ...turn(14), asked(15, 'Now test it'),
    ]
    const followed = cli()
    for (let many = 1; many <= lines.length; many++) {
      write(dir, lines.slice(0, many))
      const anew = cli()
      expect(await followed.scan()).toEqual(await anew.scan())
      expect(await followed.detail(ID)).toEqual(await anew.detail(ID))
    }
    expect((await followed.detail(ID))!.compactions).toMatchObject([{ forced: true }])
  })

  it('takes the newest name from the index', async () => {
    write(dir, simple())
    const name = (thread_name: string) => `${JSON.stringify({ id: ID, thread_name, updated_at: at(9) })}\n`
    fs.writeFileSync(path.join(dir, 'session_index.jsonl'), `${name('Old name')}{half\n${name('Cart fixes')}`)
    expect((await only()).title).toBe('Cart fixes')
  })

  it('says where a session ran by its originator, because source can be wrong', async () => {
    const ran = async (originator: string, source: string) => {
      write(dir, [begun(ID, { originator, source }), ...simple().slice(1)])
      const { where, badges } = await only()
      return [where, badges]
    }
    expect(await ran('codex-tui', 'vscode')).toEqual(['terminal', ['CLI']])
    expect(await ran('codex_exec', 'exec')).toEqual(['terminal', ['EXEC']])
    expect(await ran('codex_vscode', 'vscode')).toEqual(['editor', ['VS CODE']])
    expect(await ran('Codex Desktop', 'vscode')).toEqual(['desktop', ['DESKTOP']])
    expect(await ran('something-else', 'vscode')).toEqual([undefined, []])
  })

  describe('tokens', () => {
    it('adds up the totals of older sessions, and counts a repeated one once', async () => {
      write(dir, [
        begun(), ...turn(1), asked(2, 'Go'), counted(3, [1000, 200, 50], [1000, 200, 50]), counted(4, [1000, 200, 50], [1000, 200, 50]),
        event(4, 'token_count', { info: null }), ...turn(5, 'gpt-9-mini'), counted(6, [3000, 1000, 100], [4000, 1200, 150]),
      ])
      const { usage, daily, context } = await only()
      expect(usage).toMatchObject({
        inputTokens: 2800, outputTokens: 150, cacheReadTokens: 1200, cacheCreationTokens: 0,
        byModel: [{ model: 'gpt-9-mini', inputTokens: 2000, outputTokens: 100 }, { model: 'gpt-9-codex', inputTokens: 800, outputTokens: 50 }],
      })
      expect(daily).toEqual([{ date: today, inputTokens: 4000, outputTokens: 150 }])
      expect(context).toEqual({ initial: 1050, peak: 3100, window: 200_000, estimated: false })
    })

    it('uses the record of each request when there is one, and not the total as well', async () => {
      write(dir, [begun(), ...turn(1), asked(2, 'Go'), used(3, [1000, 200, 50]), counted(3, [1000, 200, 50], [1000, 200, 50]), used(4, [500, 0, 10], 'gpt-9-mini'), used(5, [9, 0, 9], 'gpt-9-mini', OTHER)])
      expect((await only()).usage).toMatchObject({ inputTokens: 1300, outputTokens: 60, cacheReadTokens: 200 })
    })

    it('goes on from an emptied total', async () => {
      write(dir, [begun(), ...turn(1), asked(2, 'Go'), counted(3, [1000, 0, 50], [1000, 0, 50]), counted(4, [0, 0, 0], [0, 0, 0]), counted(5, [300, 0, 5], [300, 0, 5])])
      expect((await only()).usage).toMatchObject({ inputTokens: 1300, outputTokens: 55 })
    })

    it('leaves out what a fork copied from the session it came from', async () => {
      write(dir, [
        begun(ID, { forked_from_id: OTHER }), begun(OTHER, { cwd: '/elsewhere' }), ...turn(0), asked(0, 'Old'), counted(0, [5000, 0, 500], [5000, 0, 500]), event(0, 'task_complete'),
        ...turn(30), asked(31, 'New'), counted(33, [5100, 0, 20], [10_100, 0, 520]),
      ])
      expect(await only()).toMatchObject({ nativeId: ID, cwd: '/home/dev/shop', promptCount: 1, lastPrompt: 'New', usage: { inputTokens: 5100, outputTokens: 20 } })
    })
  })

  it('shows subagents inside the session that started them, and counts their tokens there', async () => {
    write(dir, simple())
    const child = { parent_thread_id: ID, session_id: ID, source: { subagent: { thread_spawn: { parent_thread_id: ID, depth: 1 } } }, agent_role: 'explorer', agent_path: '/root/find_bug' }
    write(dir, [begun(OTHER, child), ...turn(3), used(4, [100, 0, 7], 'gpt-9-mini', OTHER), call(4, 'exec_command'), event(5, 'task_complete')], { id: OTHER })
    write(dir, [begun(THIRD, { ...child, parent_thread_id: OTHER, agent_role: undefined }), ...turn(3), used(4, [100, 0, 7], 'gpt-9-mini', THIRD)], { id: THIRD })
    const session = await only()
    expect(session).toMatchObject({ agentTypes: ['explorer', 'agent'], usage: { inputTokens: 1000, outputTokens: 64 } })
    expect(session.threads!.filter(({ kind }) => kind === 'subagent')).toMatchObject([{ id: OTHER, label: 'explorer', running: false }, { id: THIRD, label: 'agent' }])
    expect((await cli().detail(ID))!.subagents).toMatchObject([
      { agentId: OTHER, type: 'explorer', description: 'find_bug', model: 'gpt-9-mini', outputTokens: 7, toolCalls: 1 }, { agentId: THIRD },
    ])
  })

  it('leaves out what Codex runs for itself, and sessions where nothing was asked', async () => {
    write(dir, [begun(ID, { source: { subagent: 'memory_consolidation' } }), ...turn(1), used(2, [5, 0, 5])])
    write(dir, [begun(OTHER)], { id: OTHER })
    expect(await scan()).toEqual([])
  })

  it('joins the files of a session that was taken back to an earlier point', async () => {
    write(dir, simple())
    write(dir, [begun(ID, { history_base: { thread_id: ID, end_ordinal_exclusive: 3 } }), ...turn(20), asked(21, 'Try again'), counted(22, [900, 0, 9], [1900, 200, 59])], { rollout: `_${OTHER}`, time: '2026-12-20T12-00-20' })
    expect(await only()).toMatchObject({ createdAt: at(0), promptCount: 2, lastPrompt: 'Try again', usage: { inputTokens: 1700, outputTokens: 59 } })
    expect((await cli().detail(ID))!.userMessages.map(({ content }) => content)).toEqual(['Fix the cart', 'Try again'])
  })

  it('reads archived and packed sessions', async () => {
    write(dir, simple(), { folder: 'archived_sessions' })
    const file = write(dir, [begun(OTHER), ...simple().slice(1)], { id: OTHER })
    fs.writeFileSync(`${file}.zst`, zlib.zstdCompressSync(fs.readFileSync(file)))
    fs.rmSync(file)
    const [archived, packed] = (await scan()).sort((a, b) => a.nativeId.localeCompare(b.nativeId))
    expect(archived).toMatchObject({ badges: ['CLI', 'ARCHIVED'], continueCommand: undefined })
    expect(packed).toMatchObject({ nativeId: OTHER, lastPrompt: 'Fix the cart' })
  })

  describe('whether it runs', () => {
    const open = (...more: object[]) => write(dir, [begun(ID, { cwd: root }), ...turn(1, 'gpt-9-codex', root), asked(2, 'Go'), ...more])
    const chat: Program = { pid: 7, command: 'codex', folder: '' }
    const here = (over: Partial<Program> = {}) => [{ ...chat, folder: root, ...over }]

    it('runs while a Codex in its folder has been open since before it was last used', async () => {
      age(open(event(6, 'task_complete')), 30 * MINUTE)
      const before = new Date(Date.now() - 60 * MINUTE).toISOString()
      expect(await only(here({ startedAt: before }))).toMatchObject({ status: 'running', turn: 'ready' })
      expect((await only(here({ startedAt: new Date().toISOString() }))).status).toBe('ended')
      expect((await only(here({ startedAt: before, folder: dir }))).status).toBe('ended')
      // Another program that has Codex's path behind it. The first is npm's script, and the program itself is there too.
      for (const command of [`node ${root}/codex`, '/usr/bin/node /opt/bin/codex', '/usr/bin/vim /src/codex', '/usr/bin/vim src/codex'])
        expect((await only(here({ startedAt: before, command }))).status).toBe('ended')
      expect((await only()).status).toBe('ended')
    })

    it('runs when the command names it, although nothing was asked since', async () => {
      age(open(event(6, 'task_complete')), 30 * MINUTE)
      expect((await only(here({ startedAt: new Date().toISOString(), command: `/opt/bin/codex resume ${ID}` }))).status).toBe('running')
    })

    it('gives each open Codex one session, the one used last', async () => {
      age(open(), 20 * MINUTE)
      age(write(dir, [begun(OTHER, { cwd: root }), ...turn(1, 'gpt-9-codex', root), asked(2, 'Go'), event(3, 'task_complete')], { id: OTHER }), 15 * MINUTE)
      const running = (await scan(here({ startedAt: new Date(Date.now() - 60 * MINUTE).toISOString() }))).filter(({ status }) => status === 'running')
      expect(running.map(({ nativeId }) => nativeId)).toEqual([OTHER])
    })

    it('runs while its turn is open in a background Codex that was there when it began', async () => {
      vi.useFakeTimers({ now: Date.parse(at(20 * 60)), toFake: ['Date'] })
      age(open(call(3, 'exec_command')), 15 * MINUTE)
      const server = (startedAt: string) => [{ pid: 8, command: '/opt/codex app-server --listen x', terminal: false, startedAt }]
      expect(await only(server(at(-60)))).toMatchObject({ status: 'running', turn: 'working', doing: 'running' })
      expect((await only(server(at(60)))).status).toBe('ended')
    })

    it('is idle for ten minutes after the last thing that happened', async () => {
      const file = open(event(6, 'task_complete'))
      age(file, 5 * MINUTE)
      const session = await only()
      expect(session.status).toBe('idle')
      expect(session.turn).toBeUndefined()
      age(file, 11 * MINUTE)
      expect((await only()).status).toBe('ended')
    })

    it('still lists sessions when the running programs can\'t be', async () => {
      open()
      const system = { ...systemWith([]), processes: async () => { throw new Error('no') } }
      expect(await only([], { system })).toMatchObject({ status: 'running', turn: 'working' })
    })

    it('says what it is doing, and waits only for a question that Codex wrote down', async () => {
      const now = async (...more: object[]) => {
        open(...more)
        const { turn, doing } = await only()
        return [turn, doing]
      }
      expect(await now()).toEqual(['working', 'thinking'])
      expect(await now(call(3, 'shell'))).toEqual(['working', 'running'])
      expect(await now(item(3, 'custom_tool_call', { name: 'apply_patch', call_id: 'p' }))).toEqual(['working', 'editing'])
      expect(await now(call(3, 'wait_agent'))).toEqual(['working', 'helpers'])
      expect(await now(call(3, 'lookup', 'm', { namespace: 'mcp__docs' }))).toEqual(['working', 'tool'])
      expect(await now(call(3, 'shell'), answer(4, 'c3'))).toEqual(['working', 'thinking'])
      expect(await now(call(3, 'request_user_input'))).toEqual(['waiting', undefined])
      expect(await now(call(3, 'request_user_input'), answer(4, 'c3'))).toEqual(['working', 'thinking'])
    })
  })

  it('gives prompts, the context over time and each compaction', async () => {
    write(dir, [
      begun(), ...turn(1), asked(2, 'Go'), counted(3, [100_000, 0, 0], [100_000, 0, 0]), compacted(4), counted(5, [10_000, 0, 0], [110_000, 0, 0]), event(6, 'task_complete'),
      ...turn(7), compacted(8), event(9, 'task_complete'),
    ])
    expect(await cli().detail(ID)).toMatchObject({
      userMessages: [{ content: 'Go', model: 'gpt-9-codex', timestamp: at(2) }],
      tokenHistory: [{ timestamp: at(3), tokens: 100_000, utilisation: 50 }, { tokens: 10_000, utilisation: 5 }],
      compactions: [{ timestamp: at(4), triggerUtilisation: 50, forced: false, summary: 'Shop work so far.' }, { timestamp: at(8), triggerUtilisation: 5, forced: true }],
    })
    for (const other of [OTHER, '../x']) expect(await cli().detail(other)).toBeNull()
  })

  it('counts what it can\'t read, and passes over half a line', async () => {
    const counts: number[] = []
    const platform = cli([], { unreadable: (count: number) => counts.push(count) })
    const file = write(dir, simple())
    fs.appendFileSync(file, '{"timestamp":"2026')
    write(dir, [{ id: OTHER, instructions: 'an early form' }], { id: OTHER })
    expect(await platform.scan()).toHaveLength(1)
    fs.rmSync(path.join(path.dirname(file), path.basename(file).replace(ID, OTHER)))
    await platform.scan()
    expect(counts).toEqual([1, 0])
  })

  it('cuts a long last prompt, and has it whole in the detail', async () => {
    write(dir, [begun(), ...turn(1), asked(2, 'x'.repeat(5000))])
    expect((await only()).lastPrompt).toHaveLength(2001)
    expect((await cli().detail(ID))!.userMessages[0].content).toHaveLength(5000)
  })

  it('names another data folder in the command, unless it can\'t be pasted safely', async () => {
    write(dir, simple())
    const command = async (home: string) => (await only([], { home, platform: 'darwin' })).continueCommand
    expect(await command('/data/it\'s')).toBe(`CODEX_HOME='/data/it'\\''s' codex resume ${ID}`)
    expect(await command('/data/a\nb')).toBeUndefined()
  })

  it('says what is missing', async () => {
    expect(await cli().detect()).toMatchObject({ available: false, problem: 'no-data' })
    expect(await createCli({ dir: path.join(root, 'none'), log: () => {}, system: systemWith([]) }).detect()).toMatchObject({ problem: 'not-installed' })
    write(dir, simple())
    expect(await cli().detect()).toEqual({ available: true })
  })

  it('shows its own folders, and never writes in Codex\'s', async () => {
    const file = write(dir, simple())
    const before = fs.readdirSync(dir, { recursive: true })
    await cli().scan()
    expect(await cli().revealRoots(ID)).toEqual(['/home/dev/shop', path.dirname(file)])
    expect(await cli().revealRoots('../x')).toEqual([])
    expect(fs.readdirSync(dir, { recursive: true })).toEqual(before)
  })
})
