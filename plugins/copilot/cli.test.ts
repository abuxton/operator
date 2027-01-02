import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseManifest, parseRecords, type PluginManifest, type SessionRecord } from '../../core/contract'
import { describeAgentContract, describePlatformContract } from '../../core/contract/testkit'
import copilot from '.'
import { createCli } from './cli'
import { forEachLine } from '../../core/session-files'
import { resumeCommand } from './lib/workspace'

const FIXTURES = fileURLToPath(new URL('__fixtures__', import.meta.url))
const ALL = ['compactions', 'malformed', 'measured', 'old-logs', 'pruned', 'research', 'review', 'shutdown-only']
const DEAD_PID = 2 ** 22 + 12345
const MINUTE = 60_000

let root: string
let dir: string
let dataDir: string
const setUp = () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'operator-copilot-cli-'))
  dir = path.join(root, 'copilot')
  dataDir = path.join(root, 'own')
  fs.cpSync(FIXTURES, dir, { recursive: true })
  fs.mkdirSync(dataDir)
  for (const name of ALL) setAge(name, 60 * MINUTE)
}
const tearDown = () => fs.rmSync(root, { recursive: true, force: true })

const inside = (name: string, ...rest: string[]) => path.join(dir, 'session-state', name, ...rest)
const setAge = (name: string, age: number) => {
  const time = new Date(Date.now() - age)
  fs.utimesSync(inside(name, 'events.jsonl'), time, time)
}
/** As Copilot does while it has a session open. */
const open = (name: string, pid: number) => fs.writeFileSync(inside(name, `inuse.${pid}.lock`), `${pid}\n`)
const write = (name: string, lines: object[]) => {
  fs.mkdirSync(inside(name), { recursive: true })
  fs.writeFileSync(inside(name, 'workspace.yaml'), `id: ${name}\ncwd: /home/dev/project\n`)
  fs.writeFileSync(inside(name, 'events.jsonl'), lines.map((line) => JSON.stringify(line)).join('\n'))
}
const cli = (over = {}) => createCli({ dir, dataDir, log: () => {}, ...over })
const scan = async (name: string, platform = cli()): Promise<SessionRecord> =>
  (await platform.scan()).find(({ nativeId }) => nativeId === name)!
/** Every file under a folder, with what is in it. */
const contents = (folder: string) => Object.fromEntries(fs.readdirSync(folder, { recursive: true, encoding: 'utf8' }).sort()
  .filter((file) => fs.statSync(path.join(folder, file)).isFile())
  .map((file) => [file, fs.readFileSync(path.join(folder, file), 'utf8')]))

describePlatformContract('copilot', async () => {
  setUp()
  const parsed = parseManifest(JSON.parse(fs.readFileSync(new URL('operator.plugin.json', import.meta.url), 'utf8')))
  return {
    manifest: (parsed as { manifest: PluginManifest }).manifest,
    module: copilot,
    ctx: { dataDir, settings: () => ({ dataDir: dir }), log: () => {}, unreadable: () => {} },
    expectedIds: ALL,
  }
})

describeAgentContract('copilot', async () => {
  setUp()
  const put = (folder: string) => {
    fs.mkdirSync(path.join(root, folder), { recursive: true })
    fs.writeFileSync(path.join(root, folder, 'SKILL.md'), `---\nname: ${path.basename(folder)}\ndescription: Does it.\n---\nSteps.\n`)
  }
  for (const folder of ['copilot/skills/own', 'agents/skills/shared', 'repo/.github/skills/local', 'more/extra']) put(folder)
  fs.mkdirSync(path.join(root, 'repo/.git'))
  vi.stubEnv('OPERATOR_AGENTS_DIR', path.join(root, 'agents'))
  vi.stubEnv('COPILOT_SKILLS_DIRS', path.join(root, 'more'))
  return {
    module: copilot, agentId: 'copilot', dir: root, projectDirs: [path.join(root, 'repo')],
    ctx: { dataDir, settings: () => ({ dataDir: dir }), log: () => {}, unreadable: () => {} },
    expectedSkills: ['own', 'shared', 'local', 'extra'],
  }
})

describe('copilot/cli', () => {
  beforeEach(setUp)
  afterEach(tearDown)

  it('describes a session', async () => {
    expect(await scan('measured')).toMatchObject({
      title: 'Box: a start', cwd: '/home/dev/project', repository: 'dev/project', branch: 'main', kind: 'coding',
      createdAt: '2026-01-01T10:00:00.000Z', lastPrompt: 'make a box', promptCount: 1, models: ['claude-haiku-4.5'], agentVersion: '1.0.129',
      context: { peak: 48000, initial: 30000, window: 128_000, estimated: false },
      badges: ['VS CODE', 'CLI'], continueCommand: 'copilot --resume=measured',
    })
    expect(parseRecords(await cli().scan())).toMatchObject({ rejected: 0 })
  })

  describe('tokens', () => {
    const local = (day: number, hour: number) => new Date(2026, 0, day, hour).toISOString()
    const prompt = { type: 'user.message', timestamp: local(1, 22), data: { content: 'hello' } }
    const used = (timestamp: string, usage: object, event: object = {}) =>
      ({ type: 'session.usage_record', timestamp, data: { usage: { model: 'big', initiator: 'agent', ...usage } }, ...event })

    it('splits a session over midnight between two days, and by model', async () => {
      write('late', [
        prompt,
        used(local(1, 23), { inputTokens: 100, outputTokens: 10, cacheReadTokens: 60, cacheWriteTokens: 30 }),
        used(local(2, 1), { inputTokens: 200, outputTokens: 20 }),
        used(local(2, 2), { model: 'small', inputTokens: 5, outputTokens: 1 }),
      ])
      const { daily, usage } = await scan('late')
      expect(daily).toEqual([
        { date: '2026-01-01', inputTokens: 100, outputTokens: 10 },
        { date: '2026-01-02', inputTokens: 205, outputTokens: 21 },
      ])
      expect(usage).toEqual({
        inputTokens: 215, outputTokens: 31, cacheReadTokens: 60, cacheCreationTokens: 30,
        byModel: [
          { model: 'big', inputTokens: 210, outputTokens: 30, cacheReadTokens: 60, cacheCreationTokens: 30 },
          { model: 'small', inputTokens: 5, outputTokens: 1, cacheReadTokens: 0, cacheCreationTokens: 0 },
        ],
      })
    })

    it("counts a subagent's tokens, on the day they were used", async () => {
      write('helped', [
        prompt,
        used(local(1, 23), { inputTokens: 100, outputTokens: 10 }),
        used(local(2, 1), { inputTokens: 50, outputTokens: 5, initiator: 'sub-agent' }, { agentId: 'agent-1', occurredAt: local(1, 23) }),
      ])
      expect((await scan('helped')).daily).toEqual([{ date: '2026-01-01', inputTokens: 150, outputTokens: 15 }])
    })

    it('counts a request once when Copilot wrote it down twice', async () => {
      const accounting = { sourceSessionId: 'twice', sequence: 1, usageId: 'u' }
      write('twice', [prompt, used(local(1, 23), { inputTokens: 100, outputTokens: 10, accounting }),
        used(local(1, 23), { inputTokens: 100, outputTokens: 10, accounting }, { checkpoint: true })])
      expect((await scan('twice')).daily).toEqual([{ date: '2026-01-01', inputTokens: 100, outputTokens: 10 }])
    })

    it('says nothing for a session without usage events, whatever its shutdown says', async () => {
      const { usage, daily } = await scan('shutdown-only')
      expect({ usage, daily }).toEqual({ usage: undefined, daily: undefined })
    })
  })

  it('names the data folder in the command when it is not the usual one', async () => {
    expect((await scan('review', cli({ home: '/my data' }))).continueCommand).toBe(resumeCommand({ id: 'review', home: '/my data' }))
  })

  it('tells research and reviews from the rest', async () => {
    expect((await scan('research')).kind).toBe('research')
    expect(await scan('review')).toMatchObject({ kind: 'review', agentTypes: ['code-review'], lastPrompt: 'look at my change' })
  })

  it('says how a session stands', async () => {
    const status = async () => (await scan('review')).status
    expect(await status()).toBe('ended')
    setAge('review', 5 * MINUTE)
    expect(await status()).toBe('idle')
    // Left behind by a crash.
    open('review', DEAD_PID)
    expect(await status()).toBe('idle')
    open('review', process.pid)
    expect(await status()).toBe('running')
    // From before the computer last started, so the number now belongs to something else.
    fs.utimesSync(inside('review', `inuse.${process.pid}.lock`), 1, 1)
    expect(await status()).toBe('idle')
  })

  it('reports tools, files, skills and subagents as threads', async () => {
    expect((await scan('measured')).threads!.map(({ id, kind, label, count, running }) => [id, kind, label, count, running])).toEqual([
      ['tools', 'tools', 'Tools', 2, false],
      ['files', 'files', 'Files', 2, false],
      ['skill:tidy', 'skill', 'tidy', 1, false],
      ['agent-1', 'subagent', 'explore', undefined, false],
    ])
  })

  it('shows a thread as running only while its session is, and it is busy', async () => {
    const timestamp = new Date(Date.now() - 10_000).toISOString()
    write('busy', [
      { type: 'user.message', timestamp, data: { content: 'go' } },
      { type: 'tool.execution_start', timestamp, data: { toolCallId: 'a', toolName: 'task', arguments: { agent_type: 'explore' } } },
      { type: 'subagent.started', timestamp, data: { toolCallId: 'a', agentName: 'explore' } },
    ])
    const running = async () => (await scan('busy')).threads!.map((thread) => [thread.id, thread.running])
    expect(await running()).toEqual([['tools', false], ['a', false]])
    open('busy', process.pid)
    expect(await running()).toEqual([['tools', true], ['a', true]])
  })

  it('says where a session was used last, if it knows the app', async () => {
    const where = async (...lines: string[]) => {
      fs.writeFileSync(inside('review', 'workspace.yaml'), ['id: review', ...lines].join('\n'))
      return (await scan('review')).where
    }
    expect(await where('client_name: vscode-chat', 'last_client_name: github/cli')).toBe('terminal')
    expect(await where('client_name: github/cli', 'last_client_name: vscode-chat')).toBe('editor')
    expect(await where('client_name: github/cli')).toBe('terminal')
    expect(await where('client_name: something-new')).toBeUndefined()
    expect(await where()).toBeUndefined()
  })

  it('says whose turn it is and what it is doing, while it is open', async () => {
    const prompt = { type: 'user.message', data: { content: 'go' } }
    const turn = (edge: 'start' | 'end') => ({ type: `assistant.turn_${edge}`, data: { turnId: '0' } })
    const use = (toolName: string, toolCallId = 'a') => ({ type: 'tool.execution_start', data: { toolCallId, toolName, arguments: {} } })
    const done = { type: 'tool.execution_complete', data: { toolCallId: 'a' } }
    const ask = (more = {}) => ({ type: 'permission.requested', data: { requestId: 'p', permissionRequest: {}, ...more } })
    const answered = { type: 'permission.completed', data: { requestId: 'p' } }
    const now = async (...events: object[]) => {
      write('now', [prompt, ...events])
      open('now', process.pid)
      const { turn, doing } = await scan('now')
      return [turn, doing]
    }
    // Older versions wrote no turns, so a prompt alone says nothing.
    expect(await now(use('bash'))).toEqual([undefined, undefined])
    expect(await now(turn('start'))).toEqual(['working', 'thinking'])
    expect(await now(turn('start'), use('bash'))).toEqual(['working', 'running'])
    expect(await now(turn('start'), use('view'), done)).toEqual(['working', 'thinking'])
    expect(await now(turn('start'), use('task'))).toEqual(['working', 'helpers'])
    expect(await now(turn('start'), turn('end'))).toEqual(['ready', undefined])
    expect(await now(turn('start'), turn('end'), prompt)).toEqual(['working', 'thinking'])
    expect(await now(turn('start'), use('bash'), ask())).toEqual(['waiting', undefined])
    expect(await now(turn('start'), use('bash'), ask(), answered)).toEqual(['working', 'running'])
    // A hook has answered this one already.
    expect(await now(turn('start'), use('edit'), ask({ resolvedByHook: true }))).toEqual(['working', 'editing'])
    expect(await now(turn('start'), use('ask_user'))).toEqual(['waiting', undefined])
    expect(await now(turn('start'), use('ask_user'), done)).toEqual(['working', 'thinking'])
    // Closed while it asked, and opened again.
    expect(await now(turn('start'), use('bash'), ask(), { type: 'session.resume', data: {} })).toEqual(['ready', undefined])
    fs.rmSync(inside('now', `inuse.${process.pid}.lock`))
    expect((await scan('now')).turn).toBeUndefined()
  })

  it('adds the files in the rewind index', async () => {
    fs.mkdirSync(inside('review', 'rewind-snapshots'))
    fs.writeFileSync(inside('review', 'rewind-snapshots', 'index.json'), '{"filePathMap":{"a":"/x/a.ts"}}')
    expect((await scan('review')).threads).toContainEqual({ id: 'files', kind: 'files', label: 'Files', running: false, count: 1 })
    expect((await cli().detail('review'))!.filesModified).toEqual(['/x/a.ts'])
  })

  it('says why there is no context', async () => {
    expect(await scan('pruned')).toMatchObject({ contextMissing: 'pruned' })
    expect(await scan('research')).toMatchObject({ contextMissing: 'not-recorded' })
    fs.rmSync(path.join(dir, 'logs'), { recursive: true })
    expect(await scan('pruned')).toMatchObject({ contextMissing: 'not-recorded' })
  })

  it('still knows the context once Copilot has deleted its logs', async () => {
    const context = { peak: 103680, initial: 31211, window: 128_000, estimated: false }
    expect((await scan('old-logs')).context).toEqual(context)
    fs.rmSync(path.join(dir, 'logs'), { recursive: true })
    expect((await scan('old-logs')).context).toEqual(context)
  })

  it('reads what gridwatch saved, if there is nothing better', async () => {
    fs.writeFileSync(inside('pruned', 'gridwatch.json'), JSON.stringify({ tokenStats: { peakTokens: 90000, contextWindow: 128000, initialTokens: 20000 } }))
    expect((await scan('pruned')).context).toEqual({ peak: 90000, initial: 20000, window: 128_000, estimated: true })
  })

  it("changes nothing in Copilot's folder", async () => {
    const before = contents(dir)
    const platform = cli()
    await platform.scan()
    await platform.detail('old-logs')
    expect(contents(dir)).toEqual(before)
  })

  it('reads only what changed', async () => {
    const readLines = vi.fn(forEachLine)
    const platform = cli({ readLines })
    const first = await platform.scan()
    expect(readLines).toHaveBeenCalledTimes(ALL.length + 1)
    expect(await platform.scan()).toEqual(first)
    expect(readLines).toHaveBeenCalledTimes(ALL.length + 1)
    setAge('review', 30 * MINUTE)
    await platform.scan()
    expect(readLines).toHaveBeenCalledTimes(ALL.length + 2)
  })

  it('leaves out a session it cannot read, says so once, and tries again', async () => {
    const log = vi.fn()
    const unreadable = vi.fn()
    let broken = true
    const platform = cli({ log, unreadable, readLines: (file: string, onLine: (line: string) => void) =>
      (broken && file === inside('review', 'events.jsonl') ? Promise.resolve(false) : forEachLine(file, onLine)) })
    expect(await scan('review', platform)).toBeUndefined()
    expect(await platform.scan()).toHaveLength(ALL.length - 1)
    expect(log).toHaveBeenCalledTimes(1)
    expect(unreadable).toHaveBeenLastCalledWith(1)
    broken = false
    expect(await scan('review', platform)).toBeDefined()
    expect(unreadable).toHaveBeenLastCalledWith(0)
  })

  it('leaves out what is not a session, or has nothing in it', async () => {
    fs.mkdirSync(inside('.session-operation-locks'))
    fs.mkdirSync(inside('empty'))
    write('opened-only', [{ type: 'session.start', data: {} }])
    expect(await cli().scan()).toHaveLength(ALL.length)
  })

  it('shortens a very long last prompt in the list', async () => {
    write('long', [{ type: 'user.message', data: { content: 'x'.repeat(50_000) } }])
    expect((await scan('long')).lastPrompt!.length).toBeLessThan(2500)
    expect((await cli().detail('long'))!.userMessages[0].content).toHaveLength(50_000)
  })

  it('gives detail, and null once the session is gone', async () => {
    const platform = cli()
    // Before any scan.
    expect(await platform.detail('measured')).toMatchObject({
      userMessages: [{ content: 'make a box' }], tokenHistory: [{ tokens: 30000 }, { tokens: 30100 }, { tokens: 48000 }],
      filesModified: ['/home/dev/project/box.py', '/home/dev/project/b.json'], subagents: [{ agentId: 'agent-1', toolCalls: 1 }],
    })
    expect((await platform.detail('old-logs'))!.compactions).toMatchObject([{ tokensSaved: 70000 }])
    fs.rmSync(inside('measured'), { recursive: true })
    expect(await platform.detail('measured')).toBeNull()
    expect(await platform.detail('..')).toBeNull()
  })

  it('allows showing the project and the session folder', async () => {
    expect(await cli().revealRoots('review')).toEqual(['/home/dev/project', inside('review')])
    expect(await cli().revealRoots('nowhere')).toEqual([])
  })

  it('says what is missing', async () => {
    expect(await cli().detect()).toEqual({ available: true })
    const gone = path.join(dir, 'nowhere')
    expect(await cli({ dir: gone }).detect()).toEqual({ available: false, problem: 'not-installed', reason: `It looked in ${gone}` })
    fs.mkdirSync(gone)
    expect(await cli({ dir: gone }).detect()).toEqual({ available: false, problem: 'no-data', reason: `It looked in ${gone}` })
    expect(await cli({ dir: gone }).scan()).toEqual([])
  })
})
