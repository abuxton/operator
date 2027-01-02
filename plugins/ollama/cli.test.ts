import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseManifest, type PluginManifest } from '../../core/contract'
import { describeAgentContract, describePlatformContract } from '../../core/contract/testkit'
import type { Place, Process } from '../../core/process-watch'
import { createOllama } from '.'
import { chatOf, createCli } from './cli'

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
const START = Date.parse('2027-01-01T10:00:00.000Z')
const SECRET = 'my private question'

let root: string
let dataDir: string
let now: number
let open: Process[]
let places: Record<number, Place>
const setUp = () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'operator-terminal-models-'))
  dataDir = path.join(root, 'own')
  now = START + MINUTE
  open = [chat()]
  places = { 501: { folder: '/home/dev/my project', atTerminal: true } }
}
const tearDown = () => fs.rmSync(root, { recursive: true, force: true })
const chat = (over: Partial<Process> = {}): Process =>
  ({ pid: 501, startedAt: new Date(START).toISOString(), terminal: true, command: 'ollama run llama3.2', ...over })

const system = () => ({ processes: vi.fn(async () => open), placeOf: vi.fn(async (pid: number): Promise<Place> => places[pid] ?? {}) })
const cli = (over = {}) => createCli({ dir: root, dataDir, log: () => {}, system: system(), now: () => now, ...over })
const saved = () => fs.readdirSync(dataDir).map((file) => fs.readFileSync(path.join(dataDir, file), 'utf8')).join()

describePlatformContract('ollama', async () => {
  setUp()
  vi.stubEnv('OPERATOR_OLLAMA_DIR', root)
  const parsed = parseManifest(JSON.parse(fs.readFileSync(new URL('operator.plugin.json', import.meta.url), 'utf8')))
  return {
    manifest: (parsed as { manifest: PluginManifest }).manifest,
    module: createOllama(system()),
    ctx: { dataDir, settings: () => ({ port: '1' }), log: () => {}, unreadable: () => {} },
    expectedIds: [`run-501-${START / 1000}`],
  }
})

describeAgentContract('ollama', async () => {
  setUp()
  for (const folder of ['skills/own', 'agents/skills/shared', 'repo/.ollama/skills/local']) {
    fs.mkdirSync(path.join(root, folder), { recursive: true })
    fs.writeFileSync(path.join(root, folder, 'SKILL.md'), `---\nname: ${path.basename(folder)}\ndescription: Does it.\n---\nSteps.\n`)
  }
  vi.stubEnv('OPERATOR_OLLAMA_DIR', root)
  vi.stubEnv('OPERATOR_AGENTS_DIR', path.join(root, 'agents'))
  return {
    module: createOllama(system()), agentId: 'ollama', dir: root, projectDirs: [path.join(root, 'repo')],
    ctx: { dataDir, settings: () => ({ port: '1' }), log: () => {}, unreadable: () => {} },
    expectedSkills: ['own', 'shared', 'local'],
  }
})

describe('chatOf', () => {
  it('finds the model of a chat', () => {
    for (const [command, model] of [
      ['ollama run llama3.2', 'llama3.2'],
      ['/usr/local/bin/ollama run llama3.2:1b --verbose', 'llama3.2:1b'],
      ['/Applications/My Apps/Ollama.app/Contents/Resources/ollama run hf.co/someone/model-GGUF:Q4_K_M', 'hf.co/someone/model-GGUF:Q4_K_M'],
      ['ollama run --keepalive 5m --format=json --think qwen3', 'qwen3'],
      ['ollama run -x --permission-mode ask qwen3', 'qwen3'],
      ['ollama run -- qwen3', 'qwen3'],
    ]) expect(chatOf(command), command).toEqual({ title: model, model })
  })

  it("names no model where the command doesn't, as with a chat opened from the menu", () => {
    for (const command of ['ollama', '/usr/local/bin/ollama', 'ollama --verbose', 'ollama run -x']) {
      expect(chatOf(command), command).toEqual({ title: 'Ollama menu or chat' })
    }
  })

  it('takes nothing else for a chat', () => {
    for (const command of [
      'ollama serve', 'ollama pull llama3.2', 'ollama launch claude', 'ollama list', 'ollama run', 'ollama -v', 'ollama --version', 'ollama --help', '/home/dev/ollama/tool', 'vim /x/ollama',
      `ollama run llama3.2 ${SECRET}`, `ollama run --verbose llama3.2 ${SECRET}`, 'ollama run llama3.2 why?',
      `ollama run nimble --ask ${SECRET}`, 'ollama run nimble --ask=why', 'ollama run --ask why nimble',
      'ollama run --help llama3.2', 'ollama run -h',
      '/home/dev/ollama/tool run llama3.2', '/home/dev/ollama run/tool x', 'grep ollama run llama3.2', '/bin/cat /x/ollama run y',
      'my-ollama run llama3.2', 'ollama runner --model /x', 'sh -c ollama run llama3.2',
    ]) expect(chatOf(command), command).toBeUndefined()
  })
})

describe('ollama/cli', () => {
  beforeEach(setUp)
  afterEach(tearDown)

  it('describes an open chat', async () => {
    expect(await cli().scan()).toEqual([{
      nativeId: `run-501-${START / 1000}`, title: 'llama3.2', cwd: '/home/dev/my project',
      createdAt: '2027-01-01T10:00:00.000Z', updatedAt: '2027-01-01T10:01:00.000Z',
      status: 'running', where: 'terminal', kind: 'chat', promptCount: 0, toolsUsed: [], agentTypes: [], models: ['llama3.2'],
      contextMissing: 'not-recorded', badges: ['CLI'],
    }])
  })

  it('shows it as ended once it has closed, for 30 days', async () => {
    const platform = cli()
    await platform.scan()
    open = []
    now += 5 * MINUTE
    expect(await platform.scan()).toMatchObject([{ status: 'ended', updatedAt: '2027-01-01T10:01:00.000Z' }])
    now += 29 * DAY
    expect(await platform.scan()).toHaveLength(1)
    now += 2 * DAY
    expect(await platform.scan()).toEqual([])
    expect(saved()).not.toContain('llama3.2')
  })

  it('takes a number used again for a new chat', async () => {
    const platform = cli()
    await platform.scan()
    open = [chat({ startedAt: '2027-01-01T12:00:00.000Z', command: 'ollama run qwen3' })]
    now += 180 * MINUTE
    expect((await platform.scan()).map(({ title, status }) => [title, status])).toEqual([['llama3.2', 'ended'], ['qwen3', 'running']])
  })

  it('finds the same chat after Operator was closed, and its folder without asking again', async () => {
    const [first] = await cli().scan()
    const again = system()
    now += 10 * MINUTE
    expect(await cli({ system: again }).scan()).toEqual([{ ...first, updatedAt: new Date(now).toISOString() }])
    expect(again.placeOf).not.toHaveBeenCalled()
  })

  it('starts over when its own file is damaged', async () => {
    fs.mkdirSync(dataDir)
    fs.writeFileSync(path.join(dataDir, 'chats.json'), '[{"pid":')
    expect(await cli().scan()).toHaveLength(1)
  })

  it('never keeps a prompt', async () => {
    const log = vi.fn()
    open = [chat(), chat({ pid: 502, command: `ollama run llama3.2 ${SECRET}` }), chat({ pid: 503, command: `ollama run nimble --ask ${SECRET}` })]
    const records = await cli({ log }).scan()
    expect(records).toHaveLength(1)
    expect(JSON.stringify([records, log.mock.calls]) + saved()).not.toContain('private')
  })

  it('leaves out one that is not in a terminal, or is part of a pipe', async () => {
    open = [chat({ terminal: false }), chat({ pid: 502 })]
    places = { 502: { folder: '/x', atTerminal: false } }
    const given = system()
    const platform = cli({ system: given })
    expect(await platform.scan()).toEqual([])
    expect(await platform.scan()).toEqual([])
    expect(given.placeOf).toHaveBeenCalledTimes(1)
  })

  it('shows one whose folder cannot be found', async () => {
    places = {}
    const [record] = await cli().scan()
    expect(record).toMatchObject({ title: 'llama3.2', status: 'running' })
    expect(record.cwd).toBeUndefined()
  })

  it('fails when the processes cannot be listed, and keeps what it knew for the next time', async () => {
    const given = system()
    const platform = cli({ system: given })
    await platform.scan()
    given.processes.mockRejectedValueOnce(new Error('no'))
    await expect(platform.scan()).rejects.toThrow('no')
    expect(await platform.scan()).toMatchObject([{ status: 'running' }])
  })

  it('looks once at a time', async () => {
    const given = system()
    const platform = cli({ system: given })
    await Promise.all([platform.scan(), platform.scan()])
    expect(given.processes).toHaveBeenCalledTimes(1)
  })

  it('still answers when it cannot save, and says so once', async () => {
    const log = vi.fn()
    fs.writeFileSync(dataDir, 'in the way')
    const platform = cli({ log })
    expect(await platform.scan()).toHaveLength(1)
    await platform.scan()
    expect(log).toHaveBeenCalledTimes(1)
  })

  it('allows showing the folder it ran in', async () => {
    const platform = cli()
    const [{ nativeId }] = await platform.scan()
    expect(await platform.revealRoots(nativeId)).toEqual(['/home/dev/my project'])
    expect(await platform.revealRoots('run-1-1')).toEqual([])
  })

  it('says when Ollama is not there', async () => {
    expect(await cli().detect()).toEqual({ available: true })
    const gone = path.join(root, 'nowhere')
    expect(await cli({ dir: gone }).detect()).toEqual({ available: false, problem: 'not-installed', reason: `It looked in ${gone}` })
  })
})
