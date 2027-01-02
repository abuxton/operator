import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseManifest, parseRecords, type PluginManifest, type SessionRecord } from '../../core/contract'
import { describeAgentContract, describePlatformContract } from '../../core/contract/testkit'
import { createGrok } from '.'
import { createCli } from './cli'
import { answered, asks, at, began, edited, ended, event, finished, ID, open, OTHER, replied, said, started, summary, THIRD, update, usage, write } from './__fixtures__/sessions'

const DAY = new Date(at(0))
const today = [DAY.getFullYear(), DAY.getMonth() + 1, DAY.getDate()].map((part) => String(part).padStart(2, '0')).join('-')

let root: string
let dir: string
const setUp = () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'operator-grok-'))
  dir = path.join(root, 'grok')
  fs.mkdirSync(dir)
}
const tearDown = () => {
  vi.useRealTimers()
  fs.rmSync(root, { recursive: true, force: true })
}

const PID = 4242
const running = async (startedAt = at(-5)) => [{ pid: PID, startedAt, terminal: true, command: 'grok' }]
const cli = (over = {}) => createCli({ dir, log: () => {}, processes: () => running(), ...over })
const scan = async (over = {}): Promise<SessionRecord[]> => {
  const { records, problems } = parseRecords(await cli(over).scan())
  expect(problems).toEqual([])
  return records
}
const only = async (over = {}) => {
  const records = await scan(over)
  expect(records).toHaveLength(1)
  return records[0]
}
const now = (seconds: number) => vi.useFakeTimers({ now: Date.parse(at(seconds)), toFake: ['Date'] })

const manifest = () => (parseManifest(JSON.parse(fs.readFileSync(new URL('operator.plugin.json', import.meta.url), 'utf8'))) as { manifest: PluginManifest }).manifest
const contextOf = () => ({ dataDir: root, settings: () => ({ dataDir: dir }), log: () => {}, unreadable: () => {} })

describePlatformContract('grok', async () => {
  setUp()
  write(dir)
  write(dir, {}, { id: OTHER })
  return { manifest: manifest(), module: createGrok(() => running()), ctx: contextOf(), expectedIds: [ID, OTHER] }
})

describeAgentContract('grok', async () => {
  setUp()
  const put = (folder: string) => {
    fs.mkdirSync(path.join(root, folder), { recursive: true })
    fs.writeFileSync(path.join(root, folder, 'SKILL.md'), `---\nname: ${path.basename(folder)}\ndescription: Does it.\n---\nSteps.\n`)
  }
  for (const folder of ['grok/skills/own', 'grok/skills/own/inner', 'grok/skills/team/deeper', 'grok/bundled/skills/built-in', 'agents/skills/shared', 'agents/home/.claude/skills/lent',
    'repo/.grok/skills/local', 'repo/.agents/skills/common', 'repo/.cursor/skills/other']) put(folder)
  fs.mkdirSync(path.join(root, 'repo/.git'))
  fs.mkdirSync(path.join(root, 'repo/src'))
  vi.stubEnv('OPERATOR_AGENTS_DIR', path.join(root, 'agents'))
  return {
    module: createGrok(() => running()), agentId: 'grok', dir: root, projectDirs: [path.join(root, 'repo/src')], ctx: contextOf(),
    expectedSkills: ['own', 'inner', 'deeper', 'shared', 'lent', 'local', 'common', 'other'],
  }
})

describe('grok/cli', () => {
  beforeEach(setUp)
  afterEach(tearDown)

  it('shows a session with its folder, branch, model, prompts, tools and files', async () => {
    write(dir, {
      events: [
        began(1), started(2, 'run_terminal_command'), finished(3, 'run_terminal_command'), started(4, 'write'), finished(5, 'write'),
        started(6, 'use_tool'), event(6, 'mcp_tool_call_started', { server_name: 'docs', tool_name: 'lookup', call_id: 'm' }), finished(7, 'use_tool'), ended(9), began(20), ended(30),
      ],
      updates: [said(1, 'Fix the cart'), ...edited(4, '/home/dev/shop/cart.ts'), ...edited(5, '/home/dev/shop/no.ts', 'failed'), said(20, 'Now test it', 1)],
    })
    expect(await only()).toMatchObject({
      nativeId: ID, title: 'Cart fixes', cwd: '/home/dev/shop', repository: 'acme/shop', branch: 'feature/cart', where: 'terminal', badges: ['CLI'], kind: 'coding',
      createdAt: at(0), updatedAt: at(30), lastPrompt: 'Now test it', promptCount: 2, toolsUsed: ['run_terminal_command', 'write', 'use_tool', 'mcp__docs__lookup'],
      models: ['grok-9'], continueCommand: `grok --resume ${ID}`,
      threads: [{ id: 'tools', count: 3, lastAt: at(6) }, { id: 'files', count: 1, lastAt: at(4) }],
    })
    expect((await cli().detail(ID))!.filesModified).toEqual(['/home/dev/shop/cart.ts'])
  })

  it('doesn\'t take what Grok tells itself for a prompt, and joins one that came in pieces', async () => {
    write(dir, { updates: [said(1, 'Fix '), said(1, 'the cart'), said(5, '<system-reminder>A subagent is done</system-reminder>', 1, { syntheticPrompt: true })] })
    expect(await only()).toMatchObject({ promptCount: 1, lastPrompt: 'Fix the cart' })
  })

  it('says the same of a session that grows as of one that it reads from the beginning', async () => {
    const events = [began(1), started(2, 'write'), finished(3, 'write'), started(4, 'ask_user_question'), finished(5, 'ask_user_question'), ended(6), began(7), started(8, 'grep')]
    now(9)
    const updates = [said(1, 'Fix '), said(1, 'the cart'), ...edited(3, 'cart.ts'), said(7, 'Now test it', 1)]
    const followed = cli()
    for (let many = 1; many <= events.length; many++) {
      write(dir, { events: events.slice(0, many), updates: updates.slice(0, many) })
      const anew = cli()
      expect(await followed.scan()).toEqual(await anew.scan())
      expect(await followed.detail(ID)).toEqual(await anew.detail(ID))
    }
    expect(await followed.scan()).toMatchObject([{ promptCount: 2, lastPrompt: 'Now test it', turn: 'working', doing: 'reading' }])
  })

  it('tags a session without a screen', async () => {
    write(dir, { summary: summary({ session_kind: 'headless' }) })
    expect(await only()).toMatchObject({ where: 'terminal', badges: ['HEADLESS'] })
  })

  it('leaves out hidden sessions, subagents, and sessions where nothing was asked', async () => {
    write(dir, { summary: summary({ session_kind: 'subagent' }) })
    write(dir, { summary: summary({ hidden: true }, OTHER) }, { id: OTHER })
    write(dir, { updates: [], events: [] }, { id: THIRD })
    expect(await scan()).toEqual([])
  })

  describe('tokens', () => {
    it('gives tokens by model and day, the cached ones apart, and the cost if Grok knows it', async () => {
      write(dir, { usage: usage({ ended: 9, input: 1000, cached: 200, output: 50, ticks: 2e10 }, { ended: 30, input: 300, output: 5, model: 'grok-9-mini', ticks: 1e10 }), signals: { contextTokensUsed: 4000, contextWindowTokens: 200_000 } })
      const session = await only()
      expect(session.usage).toMatchObject({
        inputTokens: 1100, outputTokens: 55, cacheReadTokens: 200, cacheCreationTokens: 0, totalCostUSD: 3,
        byModel: [{ model: 'grok-9', inputTokens: 800, outputTokens: 50, costUSD: 2 }, { model: 'grok-9-mini', inputTokens: 300, costUSD: 1 }],
      })
      expect(session.daily).toEqual([{ date: today, inputTokens: 1300, outputTokens: 55 }])
      expect(session.context).toEqual({ initial: 5000, peak: 5000, window: 200_000, estimated: false })
      expect(session.models).toEqual(['grok-9', 'grok-9-mini'])
    })

    it('doesn\'t give a cost that Grok calls partial', async () => {
      const partial = usage({ ended: 9, input: 1000, output: 50, ticks: 2e10 })
      write(dir, { usage: { ...partial, session: { ...partial.session, costIsPartial: true } } })
      expect((await only()).usage!.totalCostUSD).toBeUndefined()
    })

    it('leaves out what a fork copied from the session it came from', async () => {
      write(dir, {
        summary: summary({ session_kind: 'fork', parent_session_id: OTHER, forked_at: at(20), created_at: at(20), last_active_at: at(40) }),
        updates: [said(1, 'Old'), ...edited(3, 'old.ts'), replied(8, 90_000), said(30, 'New', 1), replied(35, 7000)],
        events: [began(30), ended(40)],
        usage: usage({ ended: 9, input: 1000, output: 50, ticks: 2e10 }, { ended: 40, input: 300, output: 5, ticks: 1e10 }),
      })
      expect(await only()).toMatchObject({
        promptCount: 1, lastPrompt: 'New', context: { initial: 7000, peak: 7000 }, usage: { inputTokens: 300, outputTokens: 5, totalCostUSD: 1, byModel: [{ model: 'grok-9', inputTokens: 300 }] },
        daily: [{ inputTokens: 300 }],
      })
      expect(await cli().detail(ID)).toMatchObject({ userMessages: [{ content: 'New' }], filesModified: [] })
    })
  })

  it('shows subagents inside the session that started them, whose numbers hold theirs already', async () => {
    const child = (id: string, over = {}) => ({ subagent_id: id, parent_session_id: ID, child_session_id: id, subagent_type: 'explore', description: 'Find the bug', status: 'completed', started_at: at(3), completed_at: at(5), tool_calls: 4, effective_model_id: 'grok-9-mini', ...over })
    write(dir, { usage: usage({ ended: 9, input: 1000, output: 50 }), subagents: { [OTHER]: child(OTHER), [THIRD]: child(THIRD, { subagent_type: 'plan', status: 'running', completed_at: undefined, started_at: at(8), tool_calls: undefined }) } })
    write(dir, { summary: summary({ session_kind: 'subagent' }, OTHER), usage: usage({ ended: 5, input: 100, output: 7 }), signals: { contextTokensUsed: 900 } }, { id: OTHER })
    const session = await only()
    expect(session).toMatchObject({ agentTypes: ['explore', 'plan'], usage: { inputTokens: 1000, outputTokens: 50 } })
    expect(session.threads).toMatchObject([{ id: OTHER, kind: 'subagent', label: 'explore', running: false, lastAt: at(5) }, { id: THIRD, label: 'plan', running: false, lastAt: at(8) }])
    open(dir, [{ pid: PID }])
    expect((await only()).threads).toMatchObject([{ running: false }, { running: true }])
    expect((await cli().detail(ID))!.subagents).toEqual([
      { agentId: OTHER, type: 'explore', description: 'Find the bug', model: 'grok-9-mini', peakTokens: 900, outputTokens: 7, toolCalls: 4 },
      { agentId: THIRD, type: 'plan', description: 'Find the bug', model: 'grok-9-mini', peakTokens: 0, outputTokens: 0, toolCalls: 0 },
    ])
  })

  describe('whether it runs', () => {
    it('runs while Grok lists it as open and that Grok is still there', async () => {
      write(dir)
      expect((await only()).status).toBe('ended')
      open(dir, [{ pid: PID }])
      expect(await only()).toMatchObject({ status: 'running', turn: 'ready' })
      expect((await only({ processes: async () => [] })).status).toBe('ended')
      // After a crash the number can belong to another program, which began later.
      expect((await only({ processes: () => running(at(600)) })).status).toBe('ended')
      open(dir, [{ pid: PID, session_id: OTHER }])
      expect((await only()).status).toBe('ended')
    })

    it('goes by the number alone when the running programs can\'t be listed', async () => {
      write(dir)
      open(dir, [{ pid: process.pid }])
      const processes = async () => { throw new Error('no') }
      expect((await only({ processes })).status).toBe('running')
    })

    it('doesn\'t ask for the running programs when nothing is open', async () => {
      write(dir)
      const processes = vi.fn(() => running())
      await only({ processes })
      expect(processes).not.toHaveBeenCalled()
    })

    it('is at work without being listed, as in an editor, for a minute after the last sign of life', async () => {
      write(dir, { events: [began(1), started(10, 'grep')] })
      now(50)
      expect(await only()).toMatchObject({ status: 'running', turn: 'working', doing: 'reading' })
      now(100)
      expect(await only()).toMatchObject({ status: 'idle', turn: undefined, doing: undefined })
    })

    it('is idle for ten minutes after the last thing that happened', async () => {
      write(dir)
      now(5 * 60)
      expect((await only()).status).toBe('idle')
      now(11 * 60)
      expect((await only()).status).toBe('ended')
    })

    it('is ready after it was opened again, although its last turn was cut off', async () => {
      write(dir, { events: [began(1), asks(2, 'write')] })
      open(dir, [{ pid: PID, opened_at: at(60) }])
      expect(await only()).toMatchObject({ status: 'running', turn: 'ready' })
    })

    it('says what it is doing, and waits for a permission, a question and a plan', async () => {
      open(dir, [{ pid: PID }])
      const doing = async (...more: object[]) => {
        write(dir, { events: [began(1), ...more] })
        const session = await only()
        return [session.turn, session.doing]
      }
      expect(await doing()).toEqual(['working', 'thinking'])
      expect(await doing(started(2, 'run_terminal_command'))).toEqual(['working', 'running'])
      expect(await doing(started(2, 'search_replace'))).toEqual(['working', 'editing'])
      expect(await doing(started(2, 'read_file'))).toEqual(['working', 'reading'])
      expect(await doing(started(2, 'spawn_subagent'))).toEqual(['working', 'helpers'])
      expect(await doing(started(2, 'web_search'))).toEqual(['working', 'tool'])
      expect(await doing(started(2, 'write'), finished(3, 'write'))).toEqual(['working', 'thinking'])
      expect(await doing(started(2, 'write'), asks(3, 'write'))).toEqual(['waiting', undefined])
      expect(await doing(started(2, 'write'), asks(3, 'write'), answered(4, 'write'))).toEqual(['working', 'editing'])
      expect(await doing(started(2, 'write'), started(2, 'grep'), asks(3, 'write'), asks(3, 'grep'), answered(3, 'grep'))).toEqual(['waiting', undefined])
      expect(await doing(started(2, 'ask_user_question'), asks(2, 'ask_user_question'), answered(2, 'ask_user_question'))).toEqual(['waiting', undefined])
      expect(await doing(started(2, 'ask_user_question'), finished(3, 'ask_user_question'))).toEqual(['working', 'thinking'])
      expect(await doing(started(2, 'exit_plan_mode'))).toEqual(['waiting', undefined])
      expect(await doing(asks(2, 'write'), ended(3))).toEqual(['ready', undefined])
    })

    it('leaves Grok a moment to allow something by itself before it says that it waits', async () => {
      write(dir, { events: [began(1), started(10, 'write'), asks(10, 'write')] })
      open(dir, [{ pid: PID }])
      now(12)
      expect(await only()).toMatchObject({ turn: 'working', doing: 'editing' })
      now(20)
      expect((await only()).turn).toBe('waiting')
    })
  })

  it('gives prompts, the context over time and each compaction', async () => {
    write(dir, {
      signals: { contextWindowTokens: 200_000 },
      updates: [
        said(1, 'Go'), replied(3, 100_000), replied(4, 100_000), update(5, 'auto_compact_started', { tokens_used: 100_000, context_window: 200_000, percentage: 50, reason: 'x' }),
        update(6, 'auto_compact_completed', { tokens_before: 100_000, tokens_after: 9000, summary_preview: 'Shop work so far.' }), replied(7, 10_000),
        update(8, 'auto_compact_completed', { tokens_before: 10_000, tokens_after: 3000 }),
      ],
    })
    expect(await cli().detail(ID)).toMatchObject({
      userMessages: [{ content: 'Go', model: 'grok-9', timestamp: at(1) }],
      tokenHistory: [{ timestamp: at(3), tokens: 100_000, utilisation: 50 }, { timestamp: at(6), tokens: 9000, utilisation: 4.5 }, { timestamp: at(7), tokens: 10_000, utilisation: 5 }, { timestamp: at(8), tokens: 3000 }],
      compactions: [{ timestamp: at(6), triggerUtilisation: 50, forced: false, tokensSaved: 91_000, summary: 'Shop work so far.' }, { timestamp: at(8), triggerUtilisation: 5, forced: true }],
    })
    for (const other of [OTHER, '../x']) expect(await cli().detail(other)).toBeNull()
  })

  it('shows a session of which only the summary is there', async () => {
    const folder = write(dir)
    fs.rmSync(path.join(folder, 'events.jsonl'))
    expect(await only()).toMatchObject({ promptCount: 1, usage: undefined, updatedAt: at(9) })
  })

  it('keeps what it knew while Grok is still writing a file', async () => {
    const platform = cli()
    const folder = write(dir, { usage: usage({ ended: 9, input: 1000, output: 50 }) })
    const before = await platform.scan()
    for (const name of ['summary.json', 'usage.json']) fs.writeFileSync(path.join(folder, name), fs.readFileSync(path.join(folder, name), 'utf8').slice(0, 40))
    expect(await platform.scan()).toMatchObject([{ title: before[0].title, usage: before[0].usage }])
  })

  it('counts what it can\'t read, and passes over half a line', async () => {
    const counts: number[] = []
    const platform = cli({ unreadable: (count: number) => counts.push(count) })
    fs.appendFileSync(path.join(write(dir), 'updates.jsonl'), '{"timestamp":179')
    const broken = write(dir, { summary: { an: 'early form' } }, { id: OTHER })
    fs.mkdirSync(path.join(dir, 'sessions', 'x', 'not-a-session'), { recursive: true })
    expect(await platform.scan()).toHaveLength(1)
    fs.rmSync(broken, { recursive: true })
    await platform.scan()
    expect(counts).toEqual([1, 0])
  })

  it('cuts a long last prompt, and has it whole in the detail', async () => {
    write(dir, { updates: [said(1, 'x'.repeat(5000))] })
    expect((await only()).lastPrompt).toHaveLength(2001)
    expect((await cli().detail(ID))!.userMessages[0].content).toHaveLength(5000)
  })

  it('names another data folder in the command, unless it can\'t be pasted safely', async () => {
    write(dir)
    const command = async (home: string) => (await only({ home, platform: 'darwin' })).continueCommand
    expect(await command('/data/it\'s')).toBe(`GROK_HOME='/data/it'\\''s' grok --resume ${ID}`)
    expect(await command('/data/a\nb')).toBeUndefined()
  })

  it('says what is missing', async () => {
    expect(await cli().detect()).toMatchObject({ available: false, problem: 'no-data' })
    expect(await cli({ dir: path.join(root, 'none') }).detect()).toMatchObject({ problem: 'not-installed' })
    write(dir)
    expect(await cli().detect()).toEqual({ available: true })
  })

  it('shows its own folders, and never writes in Grok\'s', async () => {
    const folder = write(dir)
    const before = fs.readdirSync(dir, { recursive: true })
    await cli().scan()
    expect(await cli().revealRoots(ID)).toEqual(['/home/dev/shop', folder])
    expect(await cli().revealRoots('../x')).toEqual([])
    expect(fs.readdirSync(dir, { recursive: true })).toEqual(before)
  })
})

