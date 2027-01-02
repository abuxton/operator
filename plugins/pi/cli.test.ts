import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseManifest, parseRecords, type PluginManifest, type SessionRecord } from '../../core/contract'
import { describeAgentContract, describePlatformContract } from '../../core/contract/testkit'
import { localDay } from '../../core/stats'
import { createPi } from '.'
import { createCli } from './cli'
import { answered, asked, at, begun, entry, ID, OTHER, result, usage, write } from './__fixtures__/sessions'

const MINUTE = 60_000

let root: string
let dir: string
const setUp = () => {
  // The temporary folder can be a link, or have a short name. Programs are found in the real one.
  root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'operator-pi-')))
  dir = path.join(root, 'agent')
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
const cli = (programs: Program[] = [], over = {}) => createCli({ dir, sessions: path.join(dir, 'sessions'), log: () => {}, system: systemWith(programs), ...over })
const scan = async (...given: Parameters<typeof cli>): Promise<SessionRecord[]> => {
  const { records, problems } = parseRecords(await cli(...given).scan())
  expect(problems).toEqual([])
  return records
}
const only = async (...given: Parameters<typeof cli>) => {
  const records = await scan(...given)
  expect(records).toHaveLength(1)
  return records[0]
}
const simple = () => [begun(), asked(1, 'Fix the cart'), answered(2, { input: 1000, output: 50 })]

const manifest = () => (parseManifest(JSON.parse(fs.readFileSync(new URL('operator.plugin.json', import.meta.url), 'utf8'))) as { manifest: PluginManifest }).manifest
const contextOf = () => ({ dataDir: root, settings: () => ({ dataDir: dir }), log: () => {}, unreadable: () => {} })

describePlatformContract('pi', async () => {
  setUp()
  write(dir, simple())
  write(dir, [begun({ id: OTHER }), asked(2, 'Another')], { id: OTHER })
  return { manifest: manifest(), module: createPi(systemWith([])), ctx: contextOf(), expectedIds: [ID, OTHER] }
})

describeAgentContract('pi', async () => {
  setUp()
  const put = (folder: string) => {
    fs.mkdirSync(path.join(root, folder), { recursive: true })
    fs.writeFileSync(path.join(root, folder, 'SKILL.md'), `---\nname: ${path.basename(folder)}\ndescription: Does it.\n---\nSteps.\n`)
  }
  for (const folder of [
    'agent/skills/own', 'agents/skills/shared', 'agents/skills/group/deeper', 'agents/skills/shared/inside', 'agents/skills/.hidden/secret', 'agents/skills/node_modules/theirs',
    'repo/.agents/skills/team', 'repo/src/.pi/skills/local', 'repo/.pi/skills/above',
  ]) put(folder)
  fs.mkdirSync(path.join(root, 'repo/.git'))
  vi.stubEnv('OPERATOR_AGENTS_DIR', path.join(root, 'agents'))
  return {
    module: createPi(systemWith([])), agentId: 'pi', dir: root, projectDirs: [path.join(root, 'repo/src')], ctx: contextOf(),
    // Pi takes .pi only from the folder that it runs in.
    expectedSkills: ['own', 'shared', 'deeper', 'team', 'local'],
  }
})

describe('pi/cli', () => {
  beforeEach(setUp)
  afterEach(tearDown)

  it('shows a session with its folder, models, prompts, tools, tokens and cost', async () => {
    const file = write(dir, [
      begun(), entry(0, 'model_change', { provider: 'acme', modelId: 'router' }), asked(1, 'Fix the cart'),
      answered(2, { input: 1000, output: 50, read: 200, written: 10, cost: 0.5, calls: [['edit', { path: 'cart.ts' }], ['write', { path: '/home/dev/shop/no.ts' }], ['read', { path: '/s/review/SKILL.md' }]] }),
      result(3, '2.0'), result(3, '2.1', true), result(3, '2.2'), answered(4, { input: 100, output: 7, cost: 0.25 }),
      entry(5, 'session_info', { name: 'Old name' }), entry(6, 'session_info', { name: 'Cart fixes' }),
      asked(10, 'Now test it'), answered(12, { model: 'acme-mini', input: 300, output: 20 }),
    ])
    expect(await only()).toMatchObject({
      nativeId: ID, title: 'Cart fixes', cwd: '/home/dev/shop', kind: 'coding', createdAt: at(0), lastPrompt: 'Now test it', promptCount: 2,
      toolsUsed: ['edit', 'write', 'read'], models: ['acme-9', 'acme-mini'], context: { initial: 1260, peak: 1260, estimated: false },
      usage: {
        totalCostUSD: 0.75, inputTokens: 1400, outputTokens: 77, cacheReadTokens: 200, cacheCreationTokens: 10,
        byModel: [{ model: 'acme-9', costUSD: 0.75, inputTokens: 1100, outputTokens: 57 }, { model: 'acme-mini', inputTokens: 300, outputTokens: 20 }],
      },
      daily: [{ date: localDay(at(0)), inputTokens: 1610, outputTokens: 77 }],
      threads: [{ id: 'tools', count: 3 }, { id: 'files', count: 1 }, { id: 'skill:review', count: 1 }],
    })
    expect(await cli().detail(ID)).toMatchObject({
      userMessages: [{ content: 'Fix the cart', timestamp: at(1) }, { content: 'Now test it' }], filesModified: ['cart.ts'],
      tokenHistory: [{ timestamp: at(2), tokens: 1260 }, { timestamp: at(4), tokens: 107 }, { timestamp: at(12), tokens: 320 }],
    })
    expect(await cli().revealRoots(ID)).toEqual(['/home/dev/shop', path.dirname(file)])
  })

  it('counts what Pi used besides its answers', async () => {
    write(dir, [
      ...simple(), entry(3, 'usage', { kind: 'cache_warm', provider: 'acme', model: 'acme-9', usage: usage({ read: 500, cost: 0.1 }) }),
      entry(4, 'compaction', { summary: 'Shop work.', tokensBefore: 1050, usage: usage({ input: 30, output: 3 }) }), entry(5, 'branch_summary', { summary: 'Other.', usage: usage({ input: 5, output: 1 }) }),
    ])
    expect(await only()).toMatchObject({ context: { peak: 1050 }, usage: { totalCostUSD: 0.1, inputTokens: 1035, outputTokens: 54, cacheReadTokens: 500, byModel: [{ model: 'acme-9', inputTokens: 1000 }] } })
    expect((await cli().detail(ID))!.compactions).toMatchObject([{ timestamp: at(4), summary: 'Shop work.' }])
  })

  it('shows a skill that was asked for as it was typed', async () => {
    write(dir, [begun(), asked(1, '<skill name="review" location="/s/review/SKILL.md">\nReferences are relative to /s/review.\n\nLook well.\n</skill>\n\nthe cart'), answered(2)])
    expect(await only()).toMatchObject({ lastPrompt: '/skill:review the cart', threads: [{ id: 'skill:review', count: 1 }] })
  })

  it('leaves out what a fork copied from the session it came from', async () => {
    write(dir, [begun({ timestamp: at(100), parentSession: '/x.jsonl' }), asked(1, 'Old'), answered(2, { input: 5000, output: 500, calls: [['bash']] }), result(3, '2.0'), entry(4, 'session_info', { name: 'Cart fixes' }), asked(101, 'New'), answered(102, { input: 70, output: 7 })])
    expect(await only()).toMatchObject({ title: 'Cart fixes', promptCount: 1, lastPrompt: 'New', toolsUsed: [], usage: { inputTokens: 70, outputTokens: 7 } })
  })

  it('takes the size of the model\'s window from the list that Pi keeps', async () => {
    write(dir, simple())
    fs.writeFileSync(path.join(dir, 'models-store.json'), JSON.stringify({ acme: { models: [{ id: 'acme-9', contextWindow: 10_500 }] }, other: { models: [{ id: 'acme-9', contextWindow: 5 }] } }))
    expect((await only()).context).toEqual({ initial: 1050, peak: 1050, window: 10_500, estimated: true })
    expect((await cli().detail(ID))!.tokenHistory).toMatchObject([{ utilisation: 10 }])
    fs.writeFileSync(path.join(dir, 'models-store.json'), '{half')
    expect((await only()).context!.window).toBeUndefined()
  })

  describe('whether it runs', () => {
    const open = (...more: object[]) => write(dir, [begun({ cwd: root }), asked(1, 'Go'), ...more])
    const here = (over: Partial<Program> = {}): Program[] => [{ pid: 7, command: 'pi', folder: root, ...over }]

    it('runs while a Pi in its folder has been open since before it was last used', async () => {
      age(open(answered(2)), 30 * MINUTE)
      const before = new Date(Date.now() - 60 * MINUTE).toISOString()
      expect(await only(here({ startedAt: before }))).toMatchObject({ status: 'running', turn: 'ready', where: 'terminal' })
      expect((await only(here({ startedAt: new Date().toISOString() }))).status).toBe('ended')
      expect((await only(here({ startedAt: before, folder: dir }))).status).toBe('ended')
      for (const command of ['pip install x', '/usr/bin/vim pi', 'pi-rpc', 'ping pi']) expect((await only(here({ startedAt: before, command }))).status).toBe('ended')
      expect((await only()).status).toBe('ended')
    })

    it('runs while its turn is open in a Pi that was there when it began, wherever that is', async () => {
      vi.useFakeTimers({ now: Date.parse(at(20 * 60)), toFake: ['Date'] })
      const file = open(answered(2, { calls: [['bash']] }))
      age(file, 15 * MINUTE)
      const editor = (startedAt: string) => here({ command: 'pi-rpc', folder: '/', terminal: false, startedAt })
      expect(await only(editor(at(-60)))).toMatchObject({ status: 'running', turn: 'working', doing: 'running', where: undefined })
      expect((await only(editor(at(60)))).status).toBe('ended')
      // After a crash the turn stays open, and another Pi can have been there for days.
      age(file, 61 * MINUTE)
      expect((await only(editor(at(-60)))).status).toBe('ended')
    })

    it('says what it is doing, and when it is the person\'s turn', async () => {
      const now = async (...more: object[]) => {
        open(...more)
        const { turn, doing } = await only(here())
        return [turn, doing]
      }
      expect(await now()).toEqual(['working', 'thinking'])
      expect(await now(answered(2, { calls: [['bash']] }))).toEqual(['working', 'running'])
      expect(await now(answered(2, { calls: [['edit']] }))).toEqual(['working', 'editing'])
      expect(await now(answered(2, { calls: [['grep'], ['mcp__docs__look']] }), result(3, '2.1'))).toEqual(['working', 'reading'])
      expect(await now(answered(2, { calls: [['mcp__docs__look']] }))).toEqual(['working', 'tool'])
      expect(await now(answered(2, { calls: [['bash']] }), result(3, '2.0'))).toEqual(['working', 'thinking'])
      expect(await now(answered(2, { calls: [['bash']] }), result(3, '2.0', true), answered(3, { stop: 'aborted' }))).toEqual(['ready', undefined])
      expect(await now(answered(2), entry(3, 'session_info', { name: 'x' }))).toEqual(['ready', undefined])
    })

    it('is idle for ten minutes after the last thing that happened', async () => {
      age(open(answered(2)), 5 * MINUTE)
      const session = await only()
      expect(session.status).toBe('idle')
      expect(session.turn).toBeUndefined()
    })

    it('still lists sessions when the running programs can\'t be', async () => {
      age(open(answered(2)), 30 * MINUTE)
      expect((await only([], { system: { ...systemWith([]), processes: async () => { throw new Error('no') } } })).status).toBe('ended')
    })
  })

  it('goes on from where it was, and passes over half a line', async () => {
    const platform = cli()
    const file = write(dir, simple())
    await platform.scan()
    fs.appendFileSync(file, `${JSON.stringify(asked(5, 'More'))}\n{"type":"mess`)
    expect(await platform.scan()).toMatchObject([{ promptCount: 2, lastPrompt: 'More', usage: { inputTokens: 1000 } }])
  })

  it('counts what it can\'t read, and leaves out sessions where nothing was asked', async () => {
    const counts: number[] = []
    const platform = cli([], { unreadable: (count: number) => counts.push(count) })
    write(dir, simple())
    const broken = write(dir, [{ an: 'unknown form' }], { id: OTHER })
    write(dir, [begun({ id: 'empty' })], { id: 'empty' })
    expect(await platform.scan()).toHaveLength(1)
    fs.rmSync(broken)
    await platform.scan()
    expect(counts).toEqual([1, 0])
  })

  it('finds sessions in a folder of their own, without one for each project', async () => {
    fs.renameSync(path.dirname(write(dir, simple())), path.join(root, 'elsewhere'))
    expect(await only([], { sessions: path.join(root, 'elsewhere') })).toMatchObject({ nativeId: ID })
  })

  it('cuts a long last prompt, and has it whole in the detail', async () => {
    write(dir, [begun(), asked(1, 'x'.repeat(5000))])
    expect((await only()).lastPrompt).toHaveLength(2001)
    expect((await cli().detail(ID))!.userMessages[0].content).toHaveLength(5000)
    for (const other of [OTHER, '../x']) expect(await cli().detail(other)).toBeNull()
  })

  it('carries on in the session\'s folder, with the file, wherever the sessions are kept', async () => {
    const file = write(dir, simple())
    const command = async (over: object) => (await only([], { platform: 'darwin', ...over })).continueCommand
    expect(await command({})).toBe(`cd '/home/dev/shop' && pi --session '${file}'`)
    expect(await command({ home: '/data/it\'s' })).toBe(`cd '/home/dev/shop' && PI_CODING_AGENT_DIR='/data/it'\\''s' pi --session '${file}'`)
    expect(await command({ home: '/data/a\nb' })).toBeUndefined()
    expect(await command({ platform: 'win32' })).toBe(`pi --session ${ID}`)
    write(dir, [begun({ cwd: '/a\nb' }), asked(1, 'Go')])
    expect(await command({})).toBeUndefined()
  })

  it('says what is missing', async () => {
    expect(await cli().detect()).toMatchObject({ available: false, problem: 'no-data' })
    const none = path.join(root, 'none')
    expect(await createCli({ dir: none, sessions: path.join(none, 'sessions'), log: () => {}, system: systemWith([]) }).detect()).toMatchObject({ problem: 'not-installed' })
    write(dir, simple())
    expect(await cli().detect()).toEqual({ available: true })
  })
})
