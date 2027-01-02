import fs from 'node:fs'
import path from 'node:path'
import type { PlatformRuntime, PluginContext, SessionDetail, SessionRecord, ThreadRecord } from '../../core/contract'
import type { Process } from '../../core/process-watch'
import { detectFolder, FileCache, forEachLine, mapWithConcurrency, type ForEachLine } from './lib/files'
import { readEvents, readOpen, readSignals, readSubagent, readSummary, readUpdates, readUsage, type Activity, type Conversation, type Open, type Subagent, type Summary } from './lib/session'

const AT_ONCE = 8
const IDLE_FOR = 10 * 60_000
/** A session that Grok doesn't list as open counts as running for this long after the last sign of life. */
const BUSY_FOR = 60_000
/** Grok writes down a request for permission before it checks whether it may allow it by itself. */
const DECIDES_IN = 5000
/** How far apart the clocks of Grok and of the list of programs can be. */
const SAME_TIME = 5000
const MAX_SUBAGENTS = 20
/** The list is sent to the window whole, so a pasted file must not travel with it. `detail` has every prompt in full. */
const MAX_LAST_PROMPT = 2000
/** An id that is safe in a path and in a command. */
const SAFE = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,199}$/

interface Options {
  /** Grok's data folder. */
  dir: string
  /** The same, if a terminal wouldn't look there by itself. */
  home?: string
  log: PluginContext['log']
  processes(): Promise<Process[]>
  platform?: NodeJS.Platform
  /** Told on every scan how many sessions couldn't be read. */
  unreadable?(count: number): void
  readLines?: ForEachLine
}
/** What the list needs of a conversation. The prompts stay on disk. */
interface Outline { lastPrompt?: string; promptCount: number; models: string[]; files: number; filesAt?: string; first?: number; peak: number }

const outlineOf = ({ prompts, files, filesAt, samples }: Conversation): Outline => {
  const last = prompts.at(-1)?.content
  return {
    lastPrompt: last && last.length > MAX_LAST_PROMPT ? `${last.slice(0, MAX_LAST_PROMPT)}…` : last, promptCount: prompts.length,
    models: [...new Set(prompts.flatMap(({ model }) => model ?? []))], files: files.length, filesAt,
    first: samples[0]?.tokens, peak: samples.reduce((most, { tokens }) => Math.max(most, tokens), 0),
  }
}

/** Grok sessions, from the files it writes for them. Only reads. */
export function createCli({ dir, home, log, processes, platform = process.platform, unreadable: tellUnreadable, readLines = forEachLine }: Options) {
  const sessions = path.join(dir, 'sessions')
  const caches = {
    summary: new FileCache<{ summary?: Summary }>(), events: new FileCache<Activity>(), updates: new FileCache<Outline>(),
    usage: new FileCache<ReturnType<typeof readUsage>>(), signals: new FileCache<ReturnType<typeof readSignals>>(), subagents: new FileCache<{ subagent?: Subagent }>(),
  }
  let unreadable = new Set<string>()

  const namesIn = (folder: string) => fs.promises.readdir(folder).catch(() => [])
  /** Reads a small file whole. One that Grok is still writing is half there, and then what was made of it before stays. */
  const whole = <T>(of: (content: string) => T) => (file: string) => fs.promises.readFile(file, 'utf8').then((content) => {
    JSON.parse(content)
    return of(content)
  }).catch(() => null)

  /** The sessions' folders. Grok puts them in one for each project. */
  async function foldersOf(only?: string): Promise<string[]> {
    const projects = await namesIn(sessions)
    return (await Promise.all(projects.map(async (project) => (await namesIn(path.join(sessions, project)))
      .filter((name) => SAFE.test(name) && (only === undefined || name === only)).map((name) => path.join(sessions, project, name))))).flat()
  }

  const subagentsOf = async (folder: string): Promise<Subagent[]> => {
    const names = await namesIn(path.join(folder, 'subagents'))
    const read = await mapWithConcurrency(names, AT_ONCE, (name) =>
      caches.subagents.read(path.join(folder, 'subagents', name, 'meta.json'), whole((content) => ({ subagent: readSubagent(content) }))))
    return read.flatMap((found) => found?.value?.subagent ?? []).sort((a, b) => a.startedAt.localeCompare(b.startedAt))
  }

  /** When each open session was opened. */
  async function openSessions(): Promise<Map<string, number>> {
    const listed = await fs.promises.readFile(path.join(dir, 'active_sessions.json'), 'utf8').then(readOpen, () => [] as Open[])
    if (!listed.length) return new Map()
    const alive = await processes().catch(() => undefined)
    const isThere = ({ pid, at }: Open) => (alive ? alive.some((each) => each.pid === pid && Date.parse(each.startedAt) <= at + SAME_TIME) : isPidAlive(pid))
    return new Map(listed.filter(isThere).map(({ id, at }) => [id, at]))
  }

  async function readSession(folder: string) {
    const file = (name: string) => path.join(folder, name)
    const about = await caches.summary.read(file('summary.json'), whole((content) => ({ summary: readSummary(content) })))
    if (!about) return undefined
    const summary = about.value?.summary
    if (!summary || summary.id !== path.basename(folder)) return { folder, failed: true }
    if (summary.hidden) return undefined
    const { forkedAt } = summary
    const [events, updates, usage, signals, subagents] = await Promise.all([
      caches.events.read(file('events.jsonl'), (each) => readEvents(each, readLines)),
      caches.updates.read(file('updates.jsonl'), async (each) => {
        const found = await readUpdates(each, readLines, forkedAt)
        return found && outlineOf(found)
      }),
      caches.usage.read(file('usage.json'), whole((content) => readUsage(content, forkedAt))),
      caches.signals.read(file('signals.json'), whole(readSignals)),
      subagentsOf(folder),
    ])
    return {
      folder, failed: [events, updates, usage, signals].some((each) => each?.failed), summary, subagents,
      events: events?.value, asked: updates?.value, used: usage?.value, signals: signals?.value,
    }
  }

  const resumeCommand = (id: string) => {
    const resume = `grok --resume ${id}`
    // No way of setting a variable works in both of its shells.
    if (!home || platform === 'win32') return resume
    // A line break or a terminal code in a folder's name could run something as it is pasted.
    if (/\p{Cc}/u.test(home)) return undefined
    return `GROK_HOME='${home.replaceAll("'", `'\\''`)}' ${resume}`
  }

  return {
    detect: () => detectFolder(dir, [sessions]),

    async scan() {
      const [found, open] = await Promise.all([foldersOf().then((folders) => mapWithConcurrency(folders, AT_ONCE, readSession)), openSessions()])
      for (const cache of Object.values(caches)) cache.sweep()
      const failed = new Set(found.flatMap((each) => (each?.failed ? each.folder : [])))
      for (const folder of failed) if (!unreadable.has(folder)) log('warn', `Could not read ${folder}`)
      unreadable = failed
      tellUnreadable?.(failed.size)

      return found.flatMap((session): SessionRecord[] => {
        if (!session?.summary) return []
        const { summary, events, asked, used, signals, subagents } = session
        const promptCount = asked?.promptCount ?? 0
        // Opened, and closed before anything was asked.
        if (!promptCount && !used?.usage) return []
        const updated = Math.max(Date.parse(summary.updatedAt), Date.parse(events?.lastAt ?? '') || 0)
        const quiet = Date.now() - updated
        const openedAt = open.get(summary.id)
        const began = Date.parse(events?.openSince ?? '')
        // A turn from before the session was opened again was cut off.
        const atWork = openedAt === undefined ? !Number.isNaN(began) && quiet < BUSY_FOR : began >= openedAt - SAME_TIME
        const running = openedAt !== undefined || atWork
        const waiting = atWork && (events!.question || (events!.asksSince !== undefined && Date.now() - Date.parse(events!.asksSince) >= DECIDES_IN))
        const turn = !running ? undefined : waiting ? 'waiting' : atWork ? 'working' : 'ready'
        const peak = Math.max(asked?.peak ?? 0, signals?.held ?? 0)
        return [{
          nativeId: summary.id, title: summary.title, cwd: summary.cwd, repository: summary.repository, branch: summary.branch,
          createdAt: summary.createdAt, updatedAt: new Date(updated).toISOString(),
          status: running ? 'running' : quiet < IDLE_FOR ? 'idle' : 'ended',
          where: 'terminal', turn, doing: turn === 'working' ? events?.doing : undefined,
          kind: 'coding',
          lastPrompt: asked?.lastPrompt, promptCount,
          toolsUsed: events?.toolsUsed ?? [],
          agentTypes: [...new Set(subagents.map(({ type }) => type))],
          models: [...new Set([...asked?.models ?? [], ...used?.usage?.byModel.map(({ model }) => model) ?? []])],
          ...(peak
            ? { context: { peak, initial: asked?.first, window: signals?.window ?? summary.window, estimated: false } }
            : { contextMissing: 'not-recorded' as const }),
          usage: used?.usage, daily: used?.daily,
          threads: threadsOf(events, asked, subagents, running),
          badges: [summary.kind === 'headless' ? 'HEADLESS' : 'CLI'],
          continueCommand: resumeCommand(summary.id),
        }]
      })
    },

    async detail(id: string): Promise<SessionDetail | null> {
      const [folder] = await foldersOf(id)
      if (!folder) return null
      const read = <T>(where: string, name: string, of: (content: string) => T) => fs.promises.readFile(path.join(where, name), 'utf8').then(of, () => undefined)
      const summary = await read(folder, 'summary.json', readSummary)
      const [conversation, signals, subagents] = await Promise.all([
        readUpdates(path.join(folder, 'updates.jsonl'), readLines, summary?.forkedAt), read(folder, 'signals.json', readSignals), subagentsOf(folder),
      ])
      if (!summary || !conversation) throw new Error('This session could not be read.')
      const window = signals?.window ?? summary.window
      const share = (tokens: number) => (window ? Math.round((tokens / window) * 1000) / 10 : 0)
      return {
        userMessages: conversation.prompts,
        tokenHistory: conversation.samples.map(({ timestamp, tokens }) => ({ timestamp, tokens, utilisation: share(tokens) })),
        compactions: conversation.compactions.map(({ timestamp, before, after, forced, summary: kept }) =>
          ({ timestamp, triggerUtilisation: share(before), forced, tokensSaved: before - after, summary: kept })),
        filesModified: conversation.files,
        subagents: await Promise.all(subagents.map(async ({ id: agentId, type, task, model, toolCalls }) => {
          const [own] = SAFE.test(agentId) ? await foldersOf(agentId) : []
          const [held, used] = own ? await Promise.all([read(own, 'signals.json', readSignals), read(own, 'usage.json', readUsage)]) : []
          return { agentId, type, description: task, model, peakTokens: held?.held ?? 0, outputTokens: used?.usage?.outputTokens ?? 0, toolCalls }
        })),
      }
    },

    async revealRoots(id: string) {
      const [folder] = await foldersOf(id)
      if (!folder) return []
      const cwd = await fs.promises.readFile(path.join(folder, 'summary.json'), 'utf8').then((content) => readSummary(content)?.cwd, () => undefined)
      return [...(cwd ? [cwd] : []), folder]
    },
  } satisfies PlatformRuntime
}

/** True if a process with this number exists. EPERM means that it does, and isn't ours. */
function isPidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

function threadsOf(events: Activity | undefined, asked: Outline | undefined, subagents: Subagent[], open: boolean): ThreadRecord[] {
  const busy = (lastAt?: string) => open && lastAt !== undefined && Date.now() - Date.parse(lastAt) < BUSY_FOR
  return [
    ...(events?.tools.count ? [{ id: 'tools', kind: 'tools' as const, label: 'Tools', running: busy(events.tools.lastAt), ...events.tools }] : []),
    ...(asked?.files ? [{ id: 'files', kind: 'files' as const, label: 'Files', running: busy(asked.filesAt), count: asked.files, lastAt: asked.filesAt }] : []),
    // The same ids as in the detail, so that a stream can lead to one.
    ...subagents.slice(-MAX_SUBAGENTS).map(({ id, type, running, lastAt }) => ({ id, kind: 'subagent' as const, label: type, running: open && running, lastAt })),
  ]
}
