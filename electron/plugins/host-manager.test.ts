import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Request } from '../../core/contract'
import { manifest } from '../../core/contract/fixtures'
import type { PluginPackage } from './discover'
import { createHostManager, type HostProcess } from './host-manager'

type Answer = (...args: unknown[]) => unknown
/** A method that never answers. */
const hang = Symbol('hang')

/** Stands in for a plugin process. Methods answer from `answers`, then from what a healthy plugin says. */
class FakeProcess implements HostProcess {
  received: string[] = []
  alive = true
  private listeners: ((message: unknown) => void)[] = []
  private deliver(message: unknown) { this.listeners.forEach((listener) => listener(message)) }
  private exited: ((code: number) => void)[] = []

  constructor(private pkg: PluginPackage, private answers: Record<string, Answer>) {}

  port = {
    post: (message: unknown) => {
      const { id, method, args } = message as Request
      this.received.push(typeof args[0] === 'string' ? `${method} ${args[0]}` : method)
      queueMicrotask(async () => {
        if (!this.alive) return
        try {
          const value = await (this.answers[method] ?? this.healthy[method])(...args)
          if (value !== hang) this.deliver({ id, ok: true, value })
        } catch (error) {
          this.deliver({ id, ok: false, error: (error as Error).message })
        }
      })
    },
    onMessage: (listener: (message: unknown) => void) => { this.listeners.push(listener) },
  }
  private healthy: Record<string, Answer> = {
    activate: () => null,
    dispose: () => null,
    describe: () => ({
      agents: {},
      platforms: Object.fromEntries(this.pkg.manifest.contributes
        .filter(({ kind }) => kind === 'platform').map(({ id }) => [id, ['scan', 'detail']])),
    }),
    detect: () => ({ available: true }),
    scan: () => [],
  }
  send(message: unknown) { this.deliver(message) }
  kill() { this.exit(0) }
  exit(code = 1) {
    if (!this.alive) return
    this.alive = false
    this.exited.forEach((listener) => listener(code))
  }
  onExit(listener: (code: number) => void) { this.exited.push(listener) }
}

const pkg = (id: string, platforms = ['cli']): PluginPackage => ({
  dir: `/plugins/${id}`,
  manifest: manifest({
    id,
    contributes: [
      { kind: 'agent', id, name: id, sigil: id[0].toUpperCase() },
      ...platforms.map((name) => ({ kind: 'platform', id: `${id}/${name}`, agent: id, surface: 'cli', name })),
    ],
  }),
})

function setUp(packages = [pkg('acme')], options: { answers?: Record<string, Answer>; disabled?: string[] } = {}) {
  const processes: Record<string, FakeProcess[]> = {}
  const answers = options.answers ?? {}
  const host = createHostManager({
    packages,
    disabled: options.disabled ?? [],
    platform: 'darwin',
    dataDir: (id) => `/data/${id}`,
    settings: () => ({}),
    spawn: (found) => {
      const process = new FakeProcess(found, answers)
      ;(processes[found.manifest.id] ??= []).push(process)
      return process
    },
  })
  const status = (id: string) => host.status().find((plugin) => plugin.id === id)!
  const latest = (id = 'acme') => processes[id].at(-1)!
  const count = (id = 'acme') => processes[id]?.length ?? 0
  return { host, status, latest, count, answers }
}
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
const MINUTE = 60_000

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

describe('the methods of an agent', () => {
  const answers = () => ({
    describe: () => ({ agents: { acme: ['listSkills'] }, platforms: { 'acme/cli': ['scan'] } }),
    listSkills: (_id: unknown, dirs: unknown) => dirs,
  })

  it('are listed and called while its package runs', async () => {
    const { host, status, latest } = setUp([pkg('acme')], { answers: answers() })
    host.start()
    await expect(host.callAgent('acme', 'listSkills', [[]])).rejects.toThrow('acme is not running')
    await wait(0)
    expect(status('acme').methods).toEqual(['listSkills'])
    expect(await host.callAgent('acme', 'listSkills', [['/repo']])).toEqual(['/repo'])
    expect(latest().received).toContain('listSkills acme')
    await expect(host.callAgent('acme/cli', 'listSkills', [[]])).rejects.toThrow('There is no agent acme/cli')
  })

  it('work when nothing of its sessions is found, and not once it is switched off', async () => {
    const { host, status } = setUp([pkg('acme')], { answers: { ...answers(), detect: () => ({ available: false }) } })
    host.start()
    await wait(0)
    expect(await host.callAgent('acme', 'listSkills', [[]])).toEqual([])
    await host.setEnabled('acme', false)
    await expect(host.callAgent('acme', 'listSkills', [[]])).rejects.toThrow('acme is switched off')
    expect(status('acme').methods).toEqual([])
  })

  it('may take as long as a scan', async () => {
    const { host, status } = setUp([pkg('acme')], { answers: { ...answers(), listSkills: () => hang } })
    host.start()
    await wait(0)
    const asked = host.callAgent('acme', 'listSkills', [[]]).catch((error: Error) => error)
    await wait(30_000)
    expect(status('acme/cli').state).toBe('ready')
    await wait(30_100)
    expect(await asked).toBeInstanceOf(Error)
    expect(status('acme/cli').state).toBe('stale')
  })
})

describe('starting', () => {
  it('starts each package and reports it ready', async () => {
    const { host, status, latest } = setUp()
    host.start()
    expect(status('acme/cli').state).toBe('starting')
    await wait(0)
    expect(latest().received).toEqual(['activate', 'describe', 'detect acme/cli'])
    expect(status('acme/cli')).toMatchObject({ state: 'ready', methods: ['scan', 'detail'] })
    expect(status('acme')).toMatchObject({ state: 'ready', kind: 'agent', sigil: 'A' })
    expect(await host.call('acme/cli', 'scan', [])).toEqual([])
  })

  it('is unavailable, with the reason, when nothing is on this machine, and sends no scan', async () => {
    const { host, status, latest, answers } = setUp([pkg('acme')], { answers: { detect: () => ({ available: false, reason: 'No data' }) } })
    host.start()
    await wait(0)
    expect(status('acme/cli')).toMatchObject({ state: 'unavailable', reason: 'No data' })
    await expect(host.call('acme/cli', 'scan', [])).rejects.toThrow('No data')
    expect(latest().received).not.toContain('scan acme/cli')

    answers.detect = () => ({ available: true })
    await host.recheck('acme/cli')
    expect(status('acme/cli').state).toBe('ready')
  })

  it('does not run a platform made for another system', async () => {
    const mac = pkg('acme', ['cli', 'desktop'])
    Object.assign(mac.manifest.contributes[2], { os: ['win32'] })
    const { host, status, latest } = setUp([mac])
    host.start()
    await wait(0)
    expect(status('acme/desktop').state).toBe('unavailable')
    expect(latest().received).not.toContain('detect acme/desktop')
  })

  it('is unavailable when the code lacks a platform its manifest promises', async () => {
    const { host, status } = setUp([pkg('acme')], { answers: { describe: () => ({ agents: {}, platforms: {} }) } })
    host.start()
    await wait(0)
    expect(status('acme/cli')).toMatchObject({ state: 'unavailable', reason: expect.stringContaining('acme/cli') })
  })
})

describe('crashes', () => {
  it('restarts after 1, 5 and 30 seconds, then gives up until retried', async () => {
    const { host, status, latest, count } = setUp()
    host.start()
    await wait(0)
    for (const [index, seconds] of [1, 5, 30].entries()) {
      latest().exit()
      expect(status('acme/cli').state).toBe('stale')
      await wait(seconds * 1000 - 1)
      expect(count()).toBe(index + 1)
      await wait(1)
      expect(count()).toBe(index + 2)
      expect(status('acme/cli').state).toBe('ready')
    }
    latest().exit(7)
    await wait(MINUTE)
    expect(count()).toBe(4)
    expect(status('acme/cli')).toMatchObject({ state: 'failed', reason: expect.stringContaining('7') })

    await host.retry('acme')
    await wait(0)
    expect(status('acme/cli').state).toBe('ready')
    latest().exit()
    await wait(1000)
    expect(count()).toBe(6)
  })

  it('waits 1 second again after 10 quiet minutes', async () => {
    const { host, latest, count } = setUp()
    host.start()
    await wait(0)
    latest().exit()
    await wait(1000)
    await wait(10 * MINUTE)
    latest().exit()
    await wait(1000)
    expect(count()).toBe(3)
  })

  it('leaves other packages alone', async () => {
    const { host, status, latest } = setUp([pkg('acme'), pkg('beta')])
    host.start()
    await wait(0)
    latest('acme').exit()
    expect(await host.call('beta/cli', 'scan', [])).toEqual([])
    expect(status('beta/cli').state).toBe('ready')
  })

  it('rejects open calls at once', async () => {
    const { host, latest } = setUp([pkg('acme')], { answers: { scan: () => hang } })
    host.start()
    await wait(0)
    const call = expect(host.call('acme/cli', 'scan', [])).rejects.toThrow('stopped')
    latest().exit()
    await call
  })

  it('gives the last error the plugin logged as the reason', async () => {
    const { host, status, latest } = setUp()
    host.start()
    await wait(0)
    latest().send({ log: { level: 'error', message: 'out of cheese' } })
    latest().exit()
    expect(status('acme/cli').reason).toContain('out of cheese')
  })

  it('treats a failed start as a crash', async () => {
    const { host, status, count } = setUp([pkg('acme')], { answers: { activate: () => { throw new Error('bad code') } } })
    host.start()
    await wait(0)
    expect(status('acme/cli')).toMatchObject({ state: 'starting', reason: 'bad code' })
    await wait(36_000)
    expect(count()).toBe(4)
    expect(status('acme/cli')).toMatchObject({ state: 'failed', reason: 'bad code' })
  })

  it('stops and restarts a plugin that takes too long', async () => {
    const { host, latest, count } = setUp([pkg('acme')], { answers: { scan: () => hang, detail: () => hang } })
    host.start()
    await wait(0)
    const first = latest()
    const slow = expect(host.call('acme/cli', 'scan', [])).rejects.toThrow('longer than 60 seconds')
    await wait(MINUTE - 1)
    expect(first.alive).toBe(true)
    await wait(1)
    await slow
    expect(first.alive).toBe(false)
    await wait(1000)
    expect(count()).toBe(2)
    const quick = expect(host.call('acme/cli', 'detail', ['x'])).rejects.toThrow('longer than 10 seconds')
    await wait(10_000)
    await quick
  })

  it('stays up when a call merely throws', async () => {
    const { host, status, count } = setUp([pkg('acme')], { answers: { scan: () => { throw new Error('bad file') } } })
    host.start()
    await wait(0)
    await expect(host.call('acme/cli', 'scan', [])).rejects.toThrow('bad file')
    expect(count()).toBe(1)
    expect(status('acme/cli').state).toBe('ready')
  })
})

describe('switching off', () => {
  it('starts a platform that is switched on while its package is starting', async () => {
    let answerFirst: () => void = () => undefined
    const { host, status } = setUp([pkg('acme', ['cli', 'desktop'])], {
      disabled: ['acme/desktop'],
      answers: { detect: (id) => (id === 'acme/cli' ? new Promise((resolve) => { answerFirst = () => resolve({ available: true }) }) : { available: true }) },
    })
    host.start()
    await wait(0)
    await host.setEnabled('acme/desktop', true)
    answerFirst()
    await wait(0)
    expect(status('acme/desktop').state).toBe('ready')
  })

  it('stops the process with the last platform, not before', async () => {
    const { host, status, latest, count } = setUp([pkg('acme', ['cli', 'desktop'])])
    host.start()
    await wait(0)
    await host.setEnabled('acme/cli', false)
    expect(status('acme/cli')).toMatchObject({ state: 'disabled', enabled: false })
    expect(latest().alive).toBe(true)
    await host.setEnabled('acme/desktop', false)
    expect(latest().alive).toBe(false)
    expect(latest().received.at(-1)).toBe('dispose')
    await wait(MINUTE)
    expect(count()).toBe(1)

    await host.setEnabled('acme/cli', true)
    await wait(0)
    expect(status('acme/cli').state).toBe('ready')
    await host.setEnabled('acme/desktop', true)
    await wait(0)
    expect(status('acme/desktop').state).toBe('ready')
    expect(count()).toBe(2)
  })

  it("stops an agent's platforms with it, and keeps their own switches", async () => {
    const { host, status, latest } = setUp()
    host.start()
    await wait(0)
    await host.setEnabled('acme', false)
    expect(status('acme/cli')).toMatchObject({ state: 'disabled', enabled: true })
    expect(latest().alive).toBe(false)
  })

  it('starts nothing that was off', async () => {
    const { host, status, count } = setUp([pkg('acme')], { disabled: ['acme/cli'] })
    host.start()
    await wait(0)
    expect(count()).toBe(0)
    expect(status('acme/cli').state).toBe('disabled')
  })

  it('stops everything when Operator quits, even mid-scan or waiting to restart', async () => {
    const { host, latest, count } = setUp([pkg('acme'), pkg('beta')], { answers: { scan: () => hang, dispose: () => hang } })
    host.start()
    await wait(0)
    const scan = expect(host.call('acme/cli', 'scan', [])).rejects.toThrow()
    latest('beta').exit()
    const stopped = host.stop()
    await wait(2000)
    await stopped
    await scan
    await wait(MINUTE)
    expect([latest('acme').alive, latest('beta').alive]).toEqual([false, false])
    expect([count('acme'), count('beta')]).toEqual([1, 1])
  })
})

it('keeps the last 200 log lines', async () => {
  const { host, status, latest } = setUp()
  host.start()
  await wait(0)
  for (let n = 0; n < 5000; n++) latest().send({ log: { level: 'info', message: `line ${n}` } })
  const { log } = status('acme/cli')
  expect(log).toHaveLength(200)
  expect(log.at(-1)!.message).toBe('line 4999')
})

it('says when something changed', async () => {
  const { host, latest } = setUp()
  const changed = vi.fn()
  host.onChange(changed)
  host.start()
  await wait(0)
  expect(changed).toHaveBeenCalled()
  changed.mockClear()
  latest().exit()
  expect(changed).toHaveBeenCalledOnce()
})

describe('problems', () => {
  it('names what detect found, and notices when it changes', async () => {
    const { host, status, answers } = setUp(undefined, { answers: { detect: () => ({ available: false, problem: 'not-installed', reason: 'No data' }) } })
    host.start()
    await wait(0)
    expect(status('acme/cli')).toMatchObject({ state: 'unavailable', problem: 'not-installed' })
    const changed = vi.fn()
    host.onChange(changed)
    await host.recheck('acme/cli')
    expect(changed).not.toHaveBeenCalled()
    answers.detect = () => ({ available: false, problem: 'no-data', reason: 'No data' })
    await host.recheck('acme/cli')
    expect(changed).toHaveBeenCalled()
    expect(status('acme/cli').problem).toBe('no-data')
  })

  it('keeps a platform that worked, and says what is wrong now', async () => {
    const { host, status, answers } = setUp(undefined, { answers: { detect: () => ({ available: true }) } })
    host.start()
    await wait(0)
    expect(status('acme/cli').reason).toBeUndefined()
    const changed = vi.fn()
    host.onChange(changed)
    for (const available of [true, false]) {
      answers.detect = () => ({ available, reason: 'The server is off' })
      await host.recheck('acme/cli')
      expect(status('acme/cli')).toMatchObject({ state: 'ready', reason: 'The server is off' })
    }
    expect(changed).toHaveBeenCalledOnce()
    answers.detect = () => ({ available: true })
    await host.recheck('acme/cli')
    expect(status('acme/cli')).toMatchObject({ state: 'ready' })
    expect(status('acme/cli').reason).toBeUndefined()
  })

  it('takes a reason without a problem', async () => {
    const { host, status } = setUp(undefined, { answers: { detect: () => ({ available: false, reason: 'No data' }) } })
    host.start()
    await wait(0)
    expect(status('acme/cli')).toMatchObject({ state: 'unavailable', reason: 'No data' })
    expect(status('acme/cli').problem).toBeUndefined()
  })

  it('names the systems a platform works on, and starts no process for another', async () => {
    const other = pkg('acme')
    Object.assign(other.manifest.contributes[1], { os: ['win32', 'linux'] })
    const { host, status, count } = setUp([other])
    host.start()
    await wait(0)
    expect(count()).toBe(0)
    expect(status('acme/cli')).toMatchObject({ state: 'unavailable', problem: 'wrong-os', reason: 'Works on Windows and Linux only' })
  })

  it('counts the sessions a platform skipped, until it says otherwise', async () => {
    const { host, status, latest } = setUp()
    host.start()
    await wait(0)
    latest().send({ unreadable: { platformId: 'acme/cli', count: 2 } })
    expect(status('acme/cli').skipped).toBe(2)
    latest().send({ unreadable: { platformId: 'acme/cli', count: -1 } })
    expect(status('acme/cli').skipped).toBe(2)
    latest().send({ unreadable: { platformId: 'acme/cli', count: 0 } })
    expect(status('acme/cli').skipped).toBe(0)
  })

  it('shows what a platform is missing', () => {
    const limited = pkg('acme')
    Object.assign(limited.manifest.contributes[1], { limits: ['No tokens.'] })
    expect(setUp([limited]).status('acme/cli').limits).toEqual(['No tokens.'])
  })

  it('passes on what an agent and a platform need', () => {
    const needy = pkg('acme')
    const need = (title: string) => ({ requires: [{ kind: 'install', title, why: 'w', how: 'h', undo: 'u' }] })
    Object.assign(needy.manifest.contributes[0], need('Acme'))
    Object.assign(needy.manifest.contributes[1], need('Acme CLI'))
    const { status } = setUp([needy])
    expect(['acme', 'acme/cli'].map((id) => status(id).requires?.[0].title)).toEqual(['Acme', 'Acme CLI'])
  })
})
