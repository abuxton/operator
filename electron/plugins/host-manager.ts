import { z } from 'zod'
import {
  AGENT_RESULTS, description, logMessage, PLATFORM_RESULTS, PlatformError, unreadableMessage,
  type AgentArgs, type AgentMethod, type AgentResult, type PlatformArgs, type PlatformContribution, type PlatformMethod, type PlatformResult, type Port, type SettingValues,
} from '../../core/contract'
import type { LogLine, PluginStatus } from '../../core/plugins'
import { systemNames } from '../../core/support'
import type { PluginPackage } from './discover'
import { createRpcClient, RpcTimeout, type RpcClient } from './rpc'

export interface HostProcess {
  port: Port
  kill(): void
  onExit(listener: (code: number) => void): void
}

export interface HostManagerDeps {
  packages: PluginPackage[]
  /** Ids of the agents and platforms that are switched off. */
  disabled: string[]
  platform: NodeJS.Platform
  dataDir(packageId: string): string
  /** A platform's saved values, with defaults filled in. */
  settings(platformId: string): SettingValues
  spawn(pkg: PluginPackage): HostProcess
}

export interface HostManager {
  start(): void
  stop(): Promise<void>
  setEnabled(pluginId: string, on: boolean): Promise<void>
  /** Starts a package again with a clean record, whether it had failed or is running. */
  retry(packageId: string): Promise<void>
  /** Looks again for an agent that wasn't on this machine. */
  recheck(platformId: string): Promise<void>
  status(): PluginStatus[]
  call<M extends PlatformMethod>(platformId: string, method: M, args: PlatformArgs<M>): Promise<PlatformResult<M>>
  /** Needs the agent's package to run, and not that any of its platforms found something. */
  callAgent<M extends AgentMethod>(agentId: string, method: M, args: AgentArgs<M>): Promise<AgentResult<M>>
  log(packageId: string, level: LogLine['level'], message: string): void
  onChange(listener: () => void): void
}

const RESTART_AFTER = [1_000, 5_000, 30_000]
const CRASH_WINDOW = 10 * 60_000
const LOG_LINES = 200
const EXIT_LIMIT = 1_000
const timeLimit = (method: string) =>
  (method === 'scan' || method === 'annotate' || method === 'listSkills' || method === 'listPackages' ? 60_000 : method === 'dispose' ? EXIT_LIMIT : 10_000)

/** One life of a package's process. */
interface Run {
  process?: HostProcess
  rpc?: RpcClient
  exited?: Promise<void>
  lastError?: string
}

/** Waits for the process to exit, but not for ever. */
async function gone({ exited }: Run): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([exited, new Promise((resolve) => { timer = setTimeout(resolve, EXIT_LIMIT) })])
  clearTimeout(timer)
}

interface Entry {
  pkg: PluginPackage
  platforms: PlatformContribution[]
  phase: 'off' | 'starting' | 'up' | 'waiting' | 'failed'
  run?: Run
  /** Settles when the previous process has gone, so two never share a data folder. */
  closing?: Promise<void>
  timer?: ReturnType<typeof setTimeout>
  crashes: number[]
  error?: string
  /** The optional methods of each agent and platform. */
  methods: Record<string, string[]>
  found: Map<string, PlatformResult<'detect'>>
  /** How many sessions each platform's latest scan skipped. */
  skipped: Map<string, number>
  /** Platforms that have worked, so their sessions may still be on screen. */
  worked: Set<string>
  log: LogLine[]
}

/** Runs each package in its own process, and restarts the ones that crash or hang (design spec, section 4.6). */
export function createHostManager(deps: HostManagerDeps): HostManager {
  const disabled = new Set(deps.disabled)
  const listeners: (() => void)[] = []
  let stopped = true

  const entries: Entry[] = deps.packages.map((pkg) => ({
    pkg,
    platforms: pkg.manifest.contributes.filter((item) => item.kind === 'platform'),
    phase: 'off', crashes: [], methods: {}, found: new Map(), skipped: new Map(), worked: new Set(), log: [],
  }))

  const changed = () => listeners.forEach((listener) => listener())
  const supported = ({ os }: PlatformContribution) => !os || (os as string[]).includes(deps.platform)
  const isOn = ({ id, agent }: PlatformContribution) => !disabled.has(id) && !disabled.has(agent)
  const runnable = (entry: Entry) => entry.platforms.filter((platform) => isOn(platform) && supported(platform))

  function log(entry: Entry, level: LogLine['level'], message: string): void {
    entry.log.push({ at: new Date().toISOString(), level, message: message.slice(0, 1000) })
    if (entry.log.length > LOG_LINES) entry.log.shift()
  }

  /** Ends this life of the process and plans the next. */
  function crash(entry: Entry, run: Run, reason: string): void {
    if (entry.run !== run) return
    entry.run = undefined
    entry.error = reason
    log(entry, 'error', reason)
    run.rpc?.close(reason)
    run.process?.kill()
    entry.closing = gone(run)
    const now = Date.now()
    entry.crashes = [...entry.crashes.filter((at) => at > now - CRASH_WINDOW), now]
    const delay = RESTART_AFTER[entry.crashes.length - 1]
    entry.phase = delay === undefined ? 'failed' : 'waiting'
    if (delay !== undefined) entry.timer = setTimeout(() => void launch(entry), delay)
    changed()
  }

  async function call<T>(entry: Entry, method: string, args: unknown[], schema: z.ZodType<T>): Promise<T> {
    const { run } = entry
    if (!run?.rpc) throw new Error(entry.error ?? 'The plugin is not running')
    try {
      return await run.rpc.call(method, args, schema)
    } catch (error) {
      if (error instanceof RpcTimeout) crash(entry, run, error.message)
      throw error
    }
  }

  async function detect(entry: Entry, platformId: string): Promise<void> {
    if (!entry.methods[platformId]?.some((method) => method === 'scan' || method === 'annotate')) {
      entry.found.set(platformId, { available: false, reason: `The plugin's code doesn't provide ${platformId}` })
      return
    }
    const { run } = entry
    const result = await call(entry, 'detect', [platformId], PLATFORM_RESULTS.detect)
      .catch((error: Error) => ({ available: false, reason: error.message, problem: error instanceof PlatformError ? error.problem : undefined }))
    if (entry.run !== run) return
    // One that worked in this run keeps what it showed. Its reason says what is wrong now.
    const available = result.available || Boolean(entry.found.get(platformId)?.available)
    entry.found.set(platformId, { ...result, available })
    if (available) entry.worked.add(platformId)
    else entry.worked.delete(platformId)
  }

  async function launch(entry: Entry): Promise<void> {
    const run: Run = {}
    entry.run = run
    entry.phase = 'starting'
    entry.found.clear()
    entry.skipped.clear()
    changed()
    await entry.closing
    if (entry.run !== run) return
    try {
      const process = deps.spawn(entry.pkg)
      run.process = process
      run.exited = new Promise((resolve) => {
        process.onExit((code) => {
          resolve()
          crash(entry, run, `It stopped unexpectedly (exit code ${code})${run.lastError ? `: ${run.lastError}` : ''}`)
        })
      })
      process.port.onMessage((message) => {
        const skipped = unreadableMessage.safeParse(message)
        if (skipped.success) entry.skipped.set(skipped.data.unreadable.platformId, skipped.data.unreadable.count)
        const parsed = logMessage.safeParse(message)
        if (!parsed.success) return
        const { level, message: text } = parsed.data.log
        if (level === 'error') run.lastError = text.slice(0, 300)
        log(entry, level, text)
      })
      run.rpc = createRpcClient(process.port, { timeoutMs: timeLimit })

      const settings = Object.fromEntries(entry.platforms.map(({ id }) => [id, deps.settings(id)]))
      await call(entry, 'activate', [{ dataDir: deps.dataDir(entry.pkg.manifest.id), settings }], z.unknown())
      const { agents, platforms } = await call(entry, 'describe', [], description)
      entry.methods = { ...agents, ...platforms }
      await Promise.all(runnable(entry).map(({ id }) => detect(entry, id)))
      if (entry.run !== run) return
      entry.phase = 'up'
      entry.error = undefined
      changed()
      // Something may have been switched on while it was starting.
      await sync(entry)
    } catch (error) {
      crash(entry, run, (error as Error).message)
    }
  }

  async function shutDown(entry: Entry): Promise<void> {
    const { run } = entry
    clearTimeout(entry.timer)
    entry.run = undefined
    entry.phase = 'off'
    entry.error = undefined
    entry.crashes = []
    entry.found.clear()
    entry.worked.clear()
    if (run?.process) {
      entry.closing = (async () => {
        await run.rpc?.call('dispose', [], z.unknown()).catch(() => undefined)
        run.rpc?.close()
        run.process!.kill()
        await gone(run)
      })()
    }
    await entry.closing
  }

  /** Makes what is running match what is switched on. */
  async function sync(entry: Entry): Promise<void> {
    const wanted = !stopped && runnable(entry).length > 0
    if (!wanted) {
      if (entry.phase !== 'off') await shutDown(entry)
    } else if (entry.phase === 'off') {
      void launch(entry)
    } else if (entry.phase === 'up') {
      await Promise.all(runnable(entry).filter(({ id }) => !entry.found.has(id)).map(({ id }) => detect(entry, id)))
    }
  }

  const find = (platformId: string) => {
    for (const entry of entries) {
      const platform = entry.platforms.find(({ id }) => id === platformId)
      if (platform) return { entry, platform }
    }
    throw new Error(`There is no plugin ${platformId}`)
  }

  function platformState(entry: Entry, platform: PlatformContribution): Pick<PluginStatus, 'state' | 'reason' | 'problem'> {
    if (!isOn(platform)) return { state: 'disabled' }
    if (!supported(platform)) return { state: 'unavailable', problem: 'wrong-os', reason: `Works on ${systemNames(platform.os!)} only` }
    if (entry.phase === 'failed') return { state: 'failed', reason: entry.error }
    const found = entry.found.get(platform.id)
    if (entry.phase !== 'up' || !found) {
      return { state: entry.worked.has(platform.id) ? 'stale' : 'starting', reason: entry.error }
    }
    return { state: found.available ? 'ready' : 'unavailable', reason: found.reason, problem: found.problem }
  }

  return {
    start() {
      stopped = false
      for (const entry of entries) void sync(entry)
    },
    async stop() {
      stopped = true
      await Promise.all(entries.map(sync))
    },
    async setEnabled(pluginId, on) {
      if (on) disabled.delete(pluginId)
      else {
        disabled.add(pluginId)
        for (const entry of entries) {
          for (const platform of entry.platforms) {
            if (isOn(platform)) continue
            entry.found.delete(platform.id)
            entry.worked.delete(platform.id)
          }
        }
      }
      changed()
      await Promise.all(entries.map(sync))
      changed()
    },
    async retry(packageId) {
      const entry = entries.find(({ pkg }) => pkg.manifest.id === packageId)
      if (!entry) throw new Error(`There is no plugin package ${packageId}`)
      await shutDown(entry)
      await sync(entry)
    },
    async recheck(platformId) {
      const { entry, platform } = find(platformId)
      if (entry.phase !== 'up' || !isOn(platform) || !supported(platform)) return
      const said = () => JSON.stringify(entry.found.get(platformId))
      const before = said()
      await detect(entry, platformId)
      if (said() !== before) changed()
    },
    status: () => entries.flatMap((entry) => {
      const { id: packageId, version, access } = entry.pkg.manifest
      return entry.pkg.manifest.contributes.map((item): PluginStatus => {
        const common = {
          id: item.id, kind: item.kind, name: item.name, packageId, version, access, requires: item.requires,
          enabled: !disabled.has(item.id), log: [...entry.log],
        }
        if (item.kind === 'agent') {
          const on = !disabled.has(item.id)
          return { ...common, agent: item.id, sigil: item.sigil, icon: item.icon, glyphs: item.glyphs, state: on ? 'ready' : 'disabled', methods: (on && entry.methods[item.id]) || [], settings: [], values: {} }
        }
        return {
          ...common, agent: item.agent, surface: item.surface, ...platformState(entry, item),
          limits: item.limits, skipped: entry.skipped.get(item.id) ?? 0,
          methods: entry.methods[item.id] ?? [], settings: item.settings ?? [], values: deps.settings(item.id),
        }
      })
    }),
    async call(platformId, method, args) {
      const { entry, platform } = find(platformId)
      const { state, reason } = platformState(entry, platform)
      if (state !== 'ready') throw new Error(reason ?? `${platform.name} is not running`)
      return call(entry, method, [platformId, ...args], PLATFORM_RESULTS[method] as unknown as z.ZodType<PlatformResult<typeof method>>)
    },
    async callAgent(agentId, method, args) {
      const entry = entries.find(({ pkg }) => pkg.manifest.contributes.some(({ kind, id }) => kind === 'agent' && id === agentId))
      if (!entry) throw new Error(`There is no agent ${agentId}`)
      if (disabled.has(agentId)) throw new Error(`${agentId} is switched off`)
      if (entry.phase !== 'up') throw new Error(entry.error ?? `${agentId} is not running`)
      return call(entry, method, [agentId, ...args], AGENT_RESULTS[method] as unknown as z.ZodType<AgentResult<typeof method>>)
    },
    log(packageId, level, message) {
      const entry = entries.find(({ pkg }) => pkg.manifest.id === packageId)
      if (entry) log(entry, level, message)
    },
    onChange(listener) { listeners.push(listener) },
  }
}
