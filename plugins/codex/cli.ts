import fs from 'node:fs'
import path from 'node:path'
import type { PlatformRuntime, PluginContext, SessionDetail, SessionRecord, SessionUsage, ThreadRecord } from '../../core/contract'
import { GrowingFiles } from '../../core/growing-files'
import { matchOpen } from '../../core/open-programs'
import { detectFolder, FileCache, forEachLine, mapWithConcurrency } from '../../core/session-files'
import { findOpen, type System } from './lib/open'
import { readPacked } from './lib/packed'
import { readRollout, type Rollout, type Uses } from './lib/rollout'

const AT_ONCE = 8
const IDLE_FOR = 10 * 60_000
/** A thread counts as running for this long after it last did something. */
const BUSY_FOR = 60_000
/** How long a turn that is still open in the background counts as running without a sign of life. One command can take long. */
const QUIET_FOR = 60 * 60_000
const MAX_SUBAGENTS = 20
/** The list is sent to the window whole, so a pasted file must not travel with it. `detail` has every prompt in full. */
const MAX_LAST_PROMPT = 2000
const FILE = /^rollout-([\dT-]{19})-([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:_[0-9a-f-]{36})?\.jsonl(?:\.zst)?$/

interface Options {
  /** Codex's data folder. */
  dir: string
  /** The same, if a terminal wouldn't look there by itself. */
  home?: string
  log: PluginContext['log']
  system: System
  platform?: NodeJS.Platform
  /** Told on every scan how many sessions couldn't be read. */
  unreadable?(count: number): void
}
/** What the list needs of a file. The prompts stay on disk. */
type Outline = Omit<Rollout, 'prompts'> & { promptCount: number; lastPrompt?: string }
interface RolloutFile { file: string; id: string; time: string; archived: boolean }
/** One session: its files, oldest first, and the newest time of any. Going back to an earlier point starts another file. */
interface Thread<T> { id: string; parts: T[]; archived: boolean; mtimeMs: number }

/** Codex sessions, from the files it writes for them. Only reads. */
export function createCli({ dir, home, log, system, platform = process.platform, unreadable: tellUnreadable }: Options) {
  const sessions = path.join(dir, 'sessions')
  const archive = path.join(dir, 'archived_sessions')
  const cache = new FileCache()
  const growing = new GrowingFiles()
  let unreadable = new Set<string>()

  async function filesOf(): Promise<RolloutFile[]> {
    const found = await Promise.all([sessions, archive].map(async (folder) =>
      (await fs.promises.readdir(folder, { recursive: true }).catch(() => [])).flatMap((name) => {
        const [, time, id] = FILE.exec(path.basename(name)) ?? []
        return id ? [{ file: path.join(folder, name), id, time, archived: folder === archive }] : []
      })))
    const all = new Map(found.flat().map((each) => [each.file, each]))
    // While Codex packs a file, both are there.
    for (const file of all.keys()) if (all.has(`${file}.zst`)) all.delete(`${file}.zst`)
    return [...all.values()].sort((a, b) => a.time.localeCompare(b.time) || a.file.localeCompare(b.file))
  }

  /** Undefined when it isn't in a form we know, and null when it can't be read. */
  const rolloutOf = (file: string) => (file.endsWith('.zst') ? readPacked(file, readRollout()) : growing.read(file, readRollout))

  const outlineOf = async (file: string): Promise<{ outline?: Outline } | null> => {
    const parsed = await rolloutOf(file)
    if (!parsed) return parsed === null ? null : {}
    const { prompts, ...rest } = parsed
    const last = prompts.at(-1)?.content
    return { outline: { ...rest, promptCount: prompts.length, lastPrompt: last && last.length > MAX_LAST_PROMPT ? `${last.slice(0, MAX_LAST_PROMPT)}…` : last } }
  }

  async function readThreads(files: RolloutFile[]): Promise<Map<string, Thread<Outline>>> {
    const threads = new Map<string, Thread<Outline>>()
    const failed = new Set<string>()
    const read = await mapWithConcurrency(files, AT_ONCE, ({ file }) => cache.read(file, outlineOf))
    files.forEach(({ file, id, archived }, index) => {
      const found = read[index]
      // It is gone.
      if (found.mtimeMs === undefined) return
      if (found.failed || !found.value?.outline) failed.add(file)
      if (!found.value?.outline) return
      const thread = threads.get(id) ?? { id, parts: [], archived, mtimeMs: 0 }
      threads.set(id, { ...thread, parts: [...thread.parts, found.value.outline], mtimeMs: Math.max(thread.mtimeMs, found.mtimeMs) })
    })
    for (const file of failed) if (!unreadable.has(file)) log('warn', `Could not read ${file}`)
    unreadable = failed
    return threads
  }

  /** The names that Codex or the person gave sessions. The last one of each counts. */
  async function readNames(): Promise<Map<string, string>> {
    const names = new Map<string, string>()
    await forEachLine(path.join(dir, 'session_index.jsonl'), (line) => {
      try {
        const { id, thread_name: name } = JSON.parse(line)
        if (typeof id === 'string' && typeof name === 'string' && name.trim()) names.set(id, name)
      } catch { /* half written, perhaps */ }
    })
    return names
  }

  const resumeCommand = (id: string) => {
    const resume = `codex resume ${id}`
    // No way of setting a variable works in both of its shells.
    if (!home || platform === 'win32') return resume
    // A line break or a terminal code in a folder's name could run something as it is pasted.
    if (/\p{Cc}/u.test(home)) return undefined
    return `CODEX_HOME='${home.replaceAll("'", `'\\''`)}' ${resume}`
  }

  return {
    detect: () => detectFolder(dir, sessions, archive),

    async scan() {
      const [threads, names, { open, servers }] = await Promise.all([
        filesOf().then(readThreads), readNames(),
        // Without this list only what is happening in the files tells.
        findOpen(system).catch(() => ({ open: [], servers: [] as number[] })),
      ])
      tellUnreadable?.(unreadable.size)
      cache.sweep()
      growing.sweep()

      const own = [...threads.values()].filter(({ parts }) => !parts[0].parentId && !parts[0].internal)
      const folders = open.length ? await Promise.all(own.map(async ({ parts }) => {
        const cwd = parts.at(-1)!.cwd
        return cwd && await fs.promises.realpath(cwd).catch(() => undefined)
      })) : []
      const matched = matchOpen(open, own.map(({ id, mtimeMs }, index) => ({ id, folder: folders[index], updated: mtimeMs })))
      const childrenOf = familyOf(threads)

      return own.flatMap((thread): SessionRecord[] => {
        const { id, parts, archived } = thread
        const children = childrenOf(id)
        const last = parts.at(-1)!
        const all = [...parts, ...children.flatMap((child) => child.parts)]
        const usage = usageOf(all)
        const promptCount = sum(parts, (part) => part.promptCount)
        // Opened, and closed before anything was asked.
        if (!promptCount && !usage) return []
        const updated = Math.max(thread.mtimeMs, ...children.map(({ mtimeMs }) => mtimeMs))
        const quiet = Date.now() - updated
        const began = Date.parse(last.turnStartedAt ?? '')
        const atWork = last.turn !== undefined && last.turn !== 'ready'
          && (quiet < BUSY_FOR || (quiet < QUIET_FOR && servers.some((started) => started <= began)))
        const running = matched.has(id) || atWork
        const { where, badge } = placeOf(last)
        const samples = parts.flatMap((part) => part.samples)
        return [{
          nativeId: id,
          title: names.get(id),
          cwd: last.cwd, repository: last.repository, branch: last.branch,
          createdAt: parts[0].startedAt, updatedAt: new Date(updated).toISOString(),
          status: running ? 'running' : quiet < IDLE_FOR ? 'idle' : 'ended',
          where, turn: running ? last.turn : undefined, doing: running ? last.doing : undefined,
          kind: 'coding',
          lastPrompt: parts.map((part) => part.lastPrompt).filter(Boolean).at(-1),
          promptCount,
          toolsUsed: union(parts, (part) => part.toolsUsed),
          agentTypes: [...new Set(children.map(typeOf))],
          models: union(parts, (part) => part.models),
          agentVersion: last.version,
          ...(samples.length
            ? { context: { peak: Math.max(...samples.map(({ tokens }) => tokens)), initial: samples[0].tokens, window: samples.at(-1)!.window, estimated: false } }
            : { contextMissing: 'not-recorded' as const }),
          usage,
          daily: dailyOf(all),
          threads: threadsOf(parts, children, running),
          badges: [...(badge ? [badge] : []), ...(archived ? ['ARCHIVED'] : [])],
          // Codex carries on with an archived one only once it has been taken out again.
          continueCommand: archived ? undefined : resumeCommand(id),
        }]
      })
    },

    async detail(id: string): Promise<SessionDetail | null> {
      const files = await filesOf()
      const own = files.filter((each) => each.id === id)
      if (!own.length) return null
      const parts = (await mapWithConcurrency(own, AT_ONCE, ({ file }) => rolloutOf(file))).filter((part) => !!part)
      if (!parts.length) throw new Error('This session could not be read.')
      const children = familyOf(await readThreads(files))(id)
      const share = (tokens: number, window?: number) => (window ? Math.round((tokens / window) * 1000) / 10 : 0)
      return {
        userMessages: parts.flatMap((part) => part.prompts),
        tokenHistory: parts.flatMap((part) => part.samples).map(({ timestamp, tokens, window }) => ({ timestamp, tokens, utilisation: share(tokens, window) })),
        compactions: parts.flatMap((part) => part.compactions).map(({ timestamp, before, window, forced, summary }) =>
          ({ timestamp, triggerUtilisation: share(before, window), forced, summary })),
        filesModified: union(parts, (part) => part.files),
        subagents: children.map((child) => ({
          agentId: child.id, type: typeOf(child), description: child.parts[0].task, model: child.parts.at(-1)!.models.at(-1),
          peakTokens: Math.max(0, ...child.parts.flatMap((part) => part.samples.map(({ tokens }) => tokens))),
          outputTokens: usageOf(child.parts)?.outputTokens ?? 0,
          toolCalls: sum(child.parts, (part) => part.tools.count),
        })),
      }
    },

    async revealRoots(id: string) {
      const files = (await filesOf()).filter((each) => each.id === id)
      const last = files.at(-1)
      if (!last) return []
      const cwd = (await rolloutOf(last.file))?.cwd
      return [...(cwd ? [cwd] : []), path.dirname(last.file)]
    },
  } satisfies PlatformRuntime
}

const sum = <T>(items: T[], of: (item: T) => number) => items.reduce((total, item) => total + of(item), 0)
const union = <T>(items: T[], of: (item: T) => string[]) => [...new Set(items.flatMap(of))]
const typeOf = ({ parts }: Thread<Outline>) => parts[0].agentType ?? 'agent'

/** Finds the subagents of a session, and theirs, oldest first. */
function familyOf(threads: Map<string, Thread<Outline>>) {
  const children = new Map<string, Thread<Outline>[]>()
  for (const thread of threads.values()) {
    const { parentId } = thread.parts[0]
    if (parentId) children.set(parentId, [...children.get(parentId) ?? [], thread])
  }
  return (id: string): Thread<Outline>[] => {
    const found = new Set<Thread<Outline>>()
    const look = (parent: string) => {
      for (const child of children.get(parent) ?? []) {
        if (found.has(child) || child.id === id) continue
        found.add(child)
        look(child.id)
      }
    }
    look(id)
    return [...found]
  }
}

function usageOf(parts: Pick<Rollout, 'byModel'>[]): SessionUsage | undefined {
  const models = new Map<string, SessionUsage['byModel'][number]>()
  const add = <T extends Omit<SessionUsage, 'byModel'>>(to: T, more: T): T => ({
    ...to, inputTokens: to.inputTokens + more.inputTokens, outputTokens: to.outputTokens + more.outputTokens,
    cacheReadTokens: to.cacheReadTokens + more.cacheReadTokens, cacheCreationTokens: to.cacheCreationTokens + more.cacheCreationTokens,
  })
  for (const each of parts.flatMap((part) => part.byModel)) models.set(each.model, models.has(each.model) ? add(models.get(each.model)!, each) : each)
  if (!models.size) return undefined
  const byModel = [...models.values()].sort((a, b) => b.outputTokens - a.outputTokens)
  return { ...byModel.reduce<Omit<SessionUsage, 'byModel'>>(add, { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheCreationTokens: 0 }), byModel }
}

function dailyOf(parts: Pick<Rollout, 'daily'>[]): SessionRecord['daily'] {
  const days = new Map<string, { inputTokens: number; outputTokens: number }>()
  for (const { date, inputTokens, outputTokens } of parts.flatMap((part) => part.daily)) {
    const before = days.get(date) ?? { inputTokens: 0, outputTokens: 0 }
    days.set(date, { inputTokens: before.inputTokens + inputTokens, outputTokens: before.outputTokens + outputTokens })
  }
  return [...days].map(([date, tokens]) => ({ date, ...tokens })).sort((a, b) => a.date.localeCompare(b.date))
}

/** Where a session ran. `source` says "vscode" for some that were in a terminal, so what started it counts first. */
function placeOf({ originator = '', source }: Outline): { where?: SessionRecord['where']; badge?: string } {
  if (originator === 'codex_exec' || source === 'exec') return { where: 'terminal', badge: 'EXEC' }
  if (/^codex[-_](tui|cli)/.test(originator) || source === 'cli') return { where: 'terminal', badge: 'CLI' }
  if (originator.startsWith('codex_vscode')) return { where: 'editor', badge: 'VS CODE' }
  if (originator === 'Codex Desktop') return { where: 'desktop', badge: 'DESKTOP' }
  return {}
}

function threadsOf(parts: Outline[], children: Thread<Outline>[], open: boolean): ThreadRecord[] {
  const busy = (lastAt?: string) => open && lastAt !== undefined && Date.now() - Date.parse(lastAt) < BUSY_FOR
  const newest = (times: (string | undefined)[]) => times.filter((time) => time !== undefined).sort().at(-1)
  const tools = { count: sum(parts, (part) => part.tools.count), lastAt: newest(parts.map((part) => part.tools.lastAt)) }
  const files = { count: union(parts, (part) => part.files).length, lastAt: newest(parts.map((part) => part.filesAt)) }
  const skills = new Map<string, Uses>()
  for (const [name, uses] of parts.flatMap((part) => Object.entries(part.skills))) skills.set(name, { count: (skills.get(name)?.count ?? 0) + uses.count, lastAt: uses.lastAt })
  return [
    ...(tools.count ? [{ id: 'tools', kind: 'tools' as const, label: 'Tools', running: busy(tools.lastAt), ...tools }] : []),
    ...(files.count ? [{ id: 'files', kind: 'files' as const, label: 'Files', running: busy(files.lastAt), ...files }] : []),
    ...[...skills].map(([name, uses]) => ({ id: `skill:${name}`, kind: 'skill' as const, label: name, running: busy(uses.lastAt), ...uses })),
    // The same ids as in the detail, so that a stream can lead to one.
    ...children.slice(-MAX_SUBAGENTS).map((child) => ({
      id: child.id, kind: 'subagent' as const, label: typeOf(child), running: open && child.parts.at(-1)!.turn === 'working', lastAt: new Date(child.mtimeMs).toISOString(),
    })),
  ]
}
