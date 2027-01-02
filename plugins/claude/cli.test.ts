import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseManifest, parseRecords, type PluginManifest } from '../../core/contract'
import { describeAgentContract, describePlatformContract } from '../../core/contract/testkit'
import claude from '.'
import { createCli } from './cli'
import { forEachLine } from '../../core/session-files'
import { resumeCommand } from './lib/resume'

const FIXTURES = fileURLToPath(new URL('__fixtures__', import.meta.url))
const DEAD_PID = 2 ** 22 + 12345
const MINUTE = 60_000
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

let dir: string
let project: string
const setUp = () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'operator-claude-cli-'))
  project = path.join(dir, 'projects', '-home-dev-project')
  fs.mkdirSync(project, { recursive: true })
}
const tearDown = () => fs.rmSync(dir, { recursive: true, force: true })

/** Adds a session. Its file was last changed `age` ago. */
function add(n: number, source: string | object[], age = 60 * MINUTE): string {
  const file = path.join(project, `${id(n)}.jsonl`)
  if (typeof source === 'string') fs.copyFileSync(path.join(FIXTURES, source), file)
  else fs.writeFileSync(file, source.map((line) => JSON.stringify(line)).join('\n'))
  setAge(file, age)
  return file
}
const setAge = (file: string, age: number) => fs.utimesSync(file, new Date(Date.now() - age), new Date(Date.now() - age))
function open(n: number, pid: number, more = {}) {
  fs.mkdirSync(path.join(dir, 'sessions'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'sessions', `${pid}.json`), JSON.stringify({ pid, sessionId: id(n), ...more }))
}
const cli = (over = {}) => createCli({ dir, log: () => {}, ...over })
const scanOne = async (over = {}) => (await cli(over).scan())[0]

describePlatformContract('claude', async () => {
  setUp()
  add(1, 'basic.jsonl')
  add(2, 'compaction.jsonl')
  add(3, 'cost.jsonl')
  add(4, 'metadata-only.jsonl')
  add(5, 'skills.jsonl')
  const settings = { dataDir: dir }
  // Never this computer's own desktop app.
  vi.stubEnv('OPERATOR_CLAUDE_DESKTOP_DIR', path.join(dir, 'no-app'))
  const parsed = parseManifest(JSON.parse(fs.readFileSync(new URL('operator.plugin.json', import.meta.url), 'utf8')))
  return {
    manifest: (parsed as { manifest: PluginManifest }).manifest,
    module: claude,
    ctx: { dataDir: '', settings: () => settings, log: () => {}, unreadable: () => {} },
    // Session 4 has no prompts and no tokens.
    expectedIds: [1, 2, 3, 5].map(id),
  }
})

describeAgentContract('claude', async () => {
  setUp()
  const put = (folder: string) => {
    fs.mkdirSync(path.join(dir, folder), { recursive: true })
    fs.writeFileSync(path.join(dir, folder, 'SKILL.md'), `---\nname: ${path.basename(folder)}\ndescription: Does it.\n---\nSteps.\n`)
  }
  put('skills/own')
  put('skills/synced/org/from-account')
  put('managed/from-work')
  put('repo/.claude/skills/local')
  vi.stubEnv('OPERATOR_CLAUDE_DESKTOP_DIR', path.join(dir, 'no-app'))
  vi.stubEnv('OPERATOR_CLAUDE_MANAGED_DIR', path.join(dir, 'managed'))
  const settings = { dataDir: dir }
  return {
    module: claude, agentId: 'claude', dir, projectDirs: [path.join(dir, 'repo')],
    ctx: { dataDir: '', settings: () => settings, log: () => {}, unreadable: () => {} },
    expectedSkills: ['own', 'from-account', 'from-work', 'local'],
  }
})

describe('claude/cli', () => {
  beforeEach(setUp)
  afterEach(tearDown)

  it('describes a session', async () => {
    add(3, 'cost.jsonl')
    expect(await scanOne()).toMatchObject({
      nativeId: id(3), cwd: '/home/dev/project', branch: 'main', kind: 'coding', promptCount: 1, lastPrompt: 'cost please',
      models: ['claude-opus-5-5'], agentVersion: '2.1.0', createdAt: '2026-01-01T00:00:01.000Z',
      context: { peak: 2025, initial: 1010, window: 1_000_000, estimated: false },
      usage: { totalCostUSD: 0.5, outputTokens: 151 },
    })
  })

  it('gives the command to carry on, and every place it was used from', async () => {
    const line = (entrypoint?: string) => ({ type: 'user', cwd: '/home/dev/project', entrypoint, message: { content: 'hello' } })
    add(1, [line('claude-desktop'), line('cli'), line('cli'), line('something-new')])
    expect(await scanOne()).toMatchObject({
      badges: ['DESKTOP', 'CLI'], continueCommand: resumeCommand({ id: id(1), cwd: '/home/dev/project' }),
    })
    // Older versions didn't say.
    add(1, [line()])
    expect((await scanOne()).badges).toEqual([])
  })

  it('says how a session stands', async () => {
    add(1, 'basic.jsonl')
    expect((await scanOne()).status).toBe('unknown')
    open(1, DEAD_PID)
    expect((await scanOne()).status).toBe('ended')
    add(1, 'basic.jsonl', 5 * MINUTE)
    expect((await scanOne()).status).toBe('idle')
    open(1, process.pid)
    expect((await scanOne()).status).toBe('running')
  })

  it('says where a session runs: where it was used last', async () => {
    const line = (entrypoint?: string) => ({ type: 'user', entrypoint, message: { content: 'hello' } })
    const where = async (...used: (string | undefined)[]) => {
      add(1, used.map(line))
      return (await scanOne()).where
    }
    expect(await where('claude-desktop', 'cli')).toBe('terminal')
    expect(await where('cli', 'claude-desktop', 'cli', 'claude-vscode')).toBe('editor')
    expect(await where('cli', 'claude-desktop')).toBe('desktop')
    expect(await where('remote_projects')).toBe('cloud')
    expect(await where('sdk-ts')).toBeUndefined()
    expect(await where(undefined)).toBeUndefined()
  })

  it('says whose turn it is, when Claude Code does', async () => {
    add(1, 'basic.jsonl')
    const turn = async (status?: unknown) => {
      open(1, process.pid, { status })
      return (await scanOne()).turn
    }
    expect(await turn('busy')).toBe('working')
    expect(await turn('shell')).toBe('working')
    expect(await turn('waiting')).toBe('waiting')
    expect(await turn('idle')).toBe('ready')
    // A menu that the person left open isn't a question. A new reason to wait might be one.
    for (const [waitingFor, expected] of [['permission prompt', 'waiting'], ['input needed', 'waiting'], ['something-new', 'waiting'], ['dialog open', undefined]]) {
      open(1, process.pid, { status: 'waiting', waitingFor })
      expect((await scanOne()).turn).toBe(expected)
    }
    for (const other of [undefined, 'something-new', 3]) expect(await turn(other)).toBeUndefined()
    open(1, DEAD_PID, { status: 'waiting' })
    fs.rmSync(path.join(dir, 'sessions', `${process.pid}.json`))
    expect((await scanOne()).turn).toBeUndefined()
  })

  it('says what a working session is doing, from the tools that have not answered yet', async () => {
    const prompt = { type: 'user', message: { content: 'hello' } }
    const use = (name: string, call: string) => ({ type: 'assistant', message: { content: [{ type: 'tool_use', id: call, name, input: {} }] } })
    const answer = (call: string) => ({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: call }] } })
    const doing = async (...lines: object[]) => {
      add(1, [prompt, ...lines])
      return (await scanOne()).doing
    }
    expect(await doing(use('Edit', 'a'))).toBeUndefined()
    open(1, process.pid, { status: 'busy' })
    expect(await doing()).toBe('thinking')
    expect(await doing(use('Edit', 'a'))).toBe('editing')
    expect(await doing(use('Edit', 'a'), answer('a'))).toBe('thinking')
    expect(await doing(use('Agent', 'a'), use('Read', 'b'), answer('b'))).toBe('helpers')
    expect(await doing(use('Bash', 'a'))).toBe('running')
    expect(await doing(use('Grep', 'a'))).toBe('reading')
    expect(await doing(use('mcp__things__do', 'a'))).toBe('tool')
    // One that was interrupted never gets its answer.
    expect(await doing(use('Bash', 'a'), prompt)).toBe('thinking')
    open(1, process.pid, { status: 'idle' })
    expect(await doing(use('Bash', 'a'))).toBeUndefined()
  })

  it('reads only the transcripts that changed', async () => {
    add(1, 'basic.jsonl')
    add(2, 'cost.jsonl')
    const readLines = vi.fn(forEachLine)
    const platform = cli({ readLines })
    const first = await platform.scan()
    expect(readLines).toHaveBeenCalledTimes(2)
    expect(await platform.scan()).toEqual(first)
    expect(readLines).toHaveBeenCalledTimes(2)
    add(2, 'cost.jsonl', 30 * MINUTE)
    await platform.scan()
    expect(readLines).toHaveBeenCalledTimes(3)
  })

  it('reads only what is new in a transcript that grows', async () => {
    const prompt = (content: string) => `${JSON.stringify({ type: 'user', timestamp: new Date().toISOString(), message: { content } })}\n`
    const file = path.join(project, `${id(1)}.jsonl`)
    fs.writeFileSync(file, prompt('one') + prompt('two'))
    const lines = vi.fn()
    const readLines: typeof forEachLine = (name, onLine, from) => forEachLine(name, (line, end) => { lines(); onLine(line, end) }, from)
    const platform = cli({ readLines })
    await platform.scan()
    fs.appendFileSync(file, prompt('three'))
    expect(await platform.scan()).toMatchObject([{ promptCount: 3, lastPrompt: 'three' }])
    expect((await platform.detail(id(1)))!.userMessages.map(({ content }) => content)).toEqual(['one', 'two', 'three'])
    expect(lines).toHaveBeenCalledTimes(3)
  })

  it('reports tools, files and skills as threads', async () => {
    const at = new Date(Date.now() - 10_000).toISOString()
    const tool = (name: string, input: object = {}) => ({ type: 'tool_use', name, input })
    add(1, [{ type: 'assistant', timestamp: at, message: { id: 'a', model: 'claude-opus-5-5', usage: { input_tokens: 1 }, content: [
      tool('Read'), tool('Read'), tool('Bash'), tool('Edit', { file_path: '/a' }), tool('Write', { file_path: '/b' }),
      tool('Skill', { skill: 'tidy' }), tool('Skill', { skill: 'tidy' }),
    ] } }])
    const threads = (running: boolean) => [
      { id: 'tools', kind: 'tools', label: 'Tools', running, count: 7, lastAt: at },
      { id: 'files', kind: 'files', label: 'Files', running, count: 2, lastAt: at },
      { id: 'skill:tidy', kind: 'skill', label: 'tidy', running, count: 2, lastAt: at },
    ]
    expect((await scanOne()).threads).toEqual(threads(false))
    open(1, process.pid)
    expect((await scanOne()).threads).toEqual(threads(true))
  })

  it('reports subagents as threads, running only while their session is', async () => {
    add(1, 'basic.jsonl')
    const folder = path.join(project, id(1), 'subagents')
    fs.mkdirSync(folder, { recursive: true })
    for (const [name, age] of [['a1', 10_000], ['a2', 5 * MINUTE]] as const) {
      fs.writeFileSync(path.join(folder, `agent-${name}.jsonl`), '')
      setAge(path.join(folder, `agent-${name}.jsonl`), age)
    }
    fs.writeFileSync(path.join(folder, 'agent-a1.meta.json'), '{"agentType":"Explore"}')
    const agents = async () => (await scanOne()).threads!.filter(({ kind }) => kind === 'subagent').map(({ label, running }) => [label, running])
    // The detail's own ids, so that a stream leads to its subagent.
    expect((await scanOne()).threads!.filter(({ kind }) => kind === 'subagent').map((thread) => thread.id)).toEqual(['a1', 'a2'])
    expect(await agents()).toEqual([['Explore', false], ['Subagent', false]])
    open(1, process.pid)
    expect(await agents()).toEqual([['Explore', true], ['Subagent', false]])
  })

  it('calls a session with a review subagent a review', async () => {
    add(1, [
      { type: 'user', message: { content: 'look' } },
      { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Agent', input: { subagent_type: 'pr-Reviewer' } }] } },
    ])
    expect(await scanOne()).toMatchObject({ kind: 'review', contextMissing: 'not-recorded' })
  })

  it('leaves out a transcript it cannot read, and says so once', async () => {
    add(1, 'basic.jsonl')
    const bad = add(2, 'basic.jsonl')
    add(3, 'cost.jsonl')
    const log = vi.fn()
    const platform = cli({ log, readLines: (file: string, onLine: (line: string) => void) => (file === bad ? Promise.resolve(false) : forEachLine(file, onLine)) })
    expect(await platform.scan()).toHaveLength(2)
    expect(await platform.scan()).toHaveLength(2)
    expect(log).toHaveBeenCalledTimes(1)
  })

  it('lists a session once when two folders have it, as it was last', async () => {
    add(1, 'basic.jsonl')
    const copy = path.join(dir, 'projects', 'other')
    fs.mkdirSync(copy)
    fs.copyFileSync(path.join(FIXTURES, 'cost.jsonl'), path.join(copy, `${id(1)}.jsonl`))
    const platform = cli()
    expect((await platform.scan()).map(({ lastPrompt }) => lastPrompt)).toEqual(['cost please'])
    expect((await platform.detail(id(1)))?.userMessages[0].content).toBe('cost please')
  })

  it('shortens a very long last prompt in the list', async () => {
    add(1, [{ type: 'user', message: { content: 'x'.repeat(50_000) } }])
    const platform = cli()
    expect((await platform.scan())[0].lastPrompt!.length).toBeLessThan(2500)
    expect((await platform.detail(id(1)))!.userMessages[0].content).toHaveLength(50_000)
  })

  it('gives detail, and null once the session is gone', async () => {
    const file = add(2, 'compaction.jsonl')
    const platform = cli()
    // Before any scan.
    expect(await platform.detail(id(2))).toMatchObject({
      userMessages: [{ content: 'big task' }],
      compactions: [{ forced: true, summary: 'Summary text', triggerUtilisation: 25 }],
      filesModified: [], subagents: [],
    })
    fs.rmSync(file)
    expect(await platform.detail(id(2))).toBeNull()
  })

  it('gives the usage of each subagent', async () => {
    fs.cpSync(path.join(FIXTURES, 'sub'), project, { recursive: true })
    expect((await cli().detail(id(2)))!.subagents!.map(({ agentId, type, toolCalls }) => [agentId, type, toolCalls]))
      .toEqual([['a1', 'Explore', 1], ['a2', 'unknown', 0]])
  })

  it("counts its subagents' tokens by day and by model, and reads only those that changed", async () => {
    fs.cpSync(path.join(FIXTURES, 'sub'), project, { recursive: true })
    const agent = path.join(project, id(2), 'subagents', 'agent-a1.jsonl')
    const readLines = vi.fn(forEachLine)
    const platform = cli({ readLines })
    const [first] = await platform.scan()
    expect(first).toMatchObject({
      daily: [{ inputTokens: 24_500, outputTokens: 55 }],
      usage: { inputTokens: 24_500, outputTokens: 55, byModel: [{ model: 'claude-haiku-5-5', outputTokens: 45 }, { model: 'claude-opus-5-5', outputTokens: 10 }] },
      // The main conversation's own.
      context: { peak: 3000 },
    })
    expect(readLines).toHaveBeenCalledTimes(3)
    expect(await platform.scan()).toEqual([first])
    expect(readLines).toHaveBeenCalledTimes(3)
    fs.appendFileSync(agent, `\n${JSON.stringify({ type: 'assistant', timestamp: '2026-01-03T12:00:00Z', isSidechain: true, message: { id: 's9', model: 'claude-haiku-5-5', usage: { input_tokens: 1, output_tokens: 2 } } })}`)
    expect((await platform.scan())[0].daily).toMatchObject([{ outputTokens: 55 }, { date: '2026-01-03', inputTokens: 1, outputTokens: 2 }])
    expect(readLines).toHaveBeenCalledTimes(4)
  })

  it('counts subagents that older versions wrote into the transcript itself, unless they have their own', async () => {
    const line = (over: object, usage: object) => ({ type: 'assistant', timestamp: '2026-01-02T12:00:00Z', ...over, message: { model: 'claude-opus-5-5', usage, id: JSON.stringify(over) } })
    add(2, [line({}, { input_tokens: 10, output_tokens: 1 }), line({ isSidechain: true }, { input_tokens: 20, output_tokens: 2 })])
    expect(await scanOne()).toMatchObject({ daily: [{ inputTokens: 30, outputTokens: 3 }], usage: { outputTokens: 3 }, context: { peak: 10 } })
    fs.cpSync(path.join(FIXTURES, 'sub', id(2)), path.join(project, id(2)), { recursive: true })
    expect((await scanOne()).usage).toMatchObject({ outputTokens: 46 })
  })

  it('reads only the subagents that changed when detail is asked for again', async () => {
    fs.cpSync(path.join(FIXTURES, 'sub'), project, { recursive: true })
    const readLines = vi.fn(forEachLine)
    const platform = cli({ readLines })
    const first = await platform.detail(id(2))
    expect(readLines).toHaveBeenCalledTimes(3)
    setAge(path.join(project, id(2), 'subagents', 'agent-a1.jsonl'), MINUTE)
    expect(await platform.detail(id(2))).toEqual(first)
    // The session itself and the one subagent.
    expect(readLines).toHaveBeenCalledTimes(5)
  })

  it('allows showing the project and the transcript', async () => {
    add(1, 'basic.jsonl')
    const platform = cli()
    expect(await platform.revealRoots(id(1))).toEqual(['/home/dev/project', project])
    expect(await platform.revealRoots(id(9))).toEqual([])
  })

  it('says what is missing', async () => {
    expect(await cli().detect()).toEqual({ available: true })
    const gone = path.join(dir, 'nowhere')
    expect(await createCli({ dir: gone, log: () => {} }).detect()).toEqual({ available: false, problem: 'not-installed', reason: `It looked in ${gone}` })
    fs.mkdirSync(gone)
    expect(await createCli({ dir: gone, log: () => {} }).detect()).toEqual({ available: false, problem: 'no-data', reason: `It looked in ${gone}` })
    expect(await createCli({ dir: gone, log: () => {} }).scan()).toEqual([])
  })

  it('counts the transcripts it could not read, until they are gone', async () => {
    add(1, 'basic.jsonl')
    add(2, 'cost.jsonl')
    const bad = add(3, 'skills.jsonl')
    const unreadable = vi.fn()
    const readLines: typeof forEachLine = async (file, line) => (file === bad ? false : forEachLine(file, line))
    const platform = cli({ readLines, unreadable })
    expect(await platform.scan()).toHaveLength(2)
    expect(unreadable).toHaveBeenLastCalledWith(1)
    fs.rmSync(bad)
    await platform.scan()
    expect(unreadable).toHaveBeenLastCalledWith(0)
  })

  it('gives only valid records for odd transcripts', async () => {
    add(1, 'malformed.jsonl')
    add(2, 'sidechain.jsonl')
    expect(parseRecords(await cli().scan())).toMatchObject({ rejected: 0, records: [{}, {}] })
  })
})
