import fs from 'node:fs'
import path from 'node:path'
import { PlatformError, type PlatformResult, type PlatformRuntime, type PluginContext, type SessionRecord, type SessionUsage, type ThreadRecord } from '../../core/contract'
import { matchOpen } from '../../core/open-programs'
import type { Uses } from './lib/activity'
import { Database, type Session } from './lib/database'
import { findOpen, type System } from './lib/open'

const IDLE_FOR = 10 * 60_000
/** A thread counts as running for this long after it last did something. */
const BUSY_FOR = 60_000
/** Linux can be a second or so off about when a program started. */
const SAME_TIME = 2000
const MAX_SUBAGENTS = 20
/** Test versions of OpenCode have a name of their own in it. */
const DATABASE = /^opencode(?:-[\w.-]+)?\.db$/
/** What a new session is called until OpenCode finds a name. */
const NO_NAME = /^(?:New|Child) session - \d{4}-/

interface Options {
  /** OpenCode's data folder. */
  dir: string
  /** The same, if a terminal wouldn't look there by itself. */
  home?: string
  log: PluginContext['log']
  system: System
  platform?: NodeJS.Platform
  /** Told on every scan how many sessions couldn't be read. */
  unreadable?(count: number): void
}
type Stored = Session & { database: Database }

/** OpenCode's sessions, from the database it keeps them in. Only reads. */
export function createCli({ dir, home, log, system, platform = process.platform, unreadable: tellUnreadable }: Options) {
  const databases = new Map<string, Database>()
  let unreadable = new Set<string>()

  const filesOf = async () => (await fs.promises.readdir(dir)).filter((name) => DATABASE.test(name)).map((name) => path.join(dir, name))

  async function readSessions(): Promise<Map<string, Stored>> {
    const sessions = new Map<string, Stored>()
    const failed = new Set<string>()
    for (const file of await filesOf()) {
      const database = databases.get(file) ?? new Database(file)
      databases.set(file, database)
      const found = await database.sessions().catch((error: unknown) => {
        throw new PlatformError('unreadable', `Operator can't read ${file}: ${error instanceof Error ? error.message : error}`)
      })
      for (const id of found.failed) failed.add(id)
      for (const session of found.sessions) if (session.updated > (sessions.get(session.id)?.updated ?? -1)) sessions.set(session.id, { ...session, database })
    }
    for (const id of failed) if (!unreadable.has(id)) log('warn', `Could not read session ${id}`)
    unreadable = failed
    return sessions
  }

  const resumeCommand = (id: string) => {
    const resume = `opencode --session ${id}`
    // No way of setting a variable works in both of its shells.
    if (!home || platform === 'win32') return resume
    // OpenCode is told the folder around its own. A line break or a terminal code in a folder's name could run something as it is pasted.
    if (path.basename(home) !== 'opencode' || /\p{Cc}/u.test(home)) return undefined
    return `XDG_DATA_HOME='${path.dirname(home).replaceAll("'", `'\\''`)}' ${resume}`
  }

  return {
    async detect(): Promise<PlatformResult<'detect'>> {
      try {
        if ((await filesOf()).length) return { available: true }
        return { available: false, problem: 'no-data', reason: `It looked in ${dir}` }
      } catch (error) {
        const { code } = error as NodeJS.ErrnoException
        if (code === 'EACCES' || code === 'EPERM') return { available: false, reason: `Operator isn't allowed to read ${dir}` }
        return { available: false, problem: 'not-installed', reason: `It looked in ${dir}` }
      }
    },

    async scan() {
      const [sessions, { open, started }] = await Promise.all([
        readSessions(),
        // Without this list nothing tells whether a session is open.
        findOpen(system).catch(() => ({ open: [], started: [] as number[] })),
      ])
      tellUnreadable?.(unreadable.size)

      const own = [...sessions.values()].filter(({ parentId }) => !parentId)
      const folders = open.length ? await Promise.all(own.map(({ directory }) => fs.promises.realpath(directory).catch(() => undefined))) : []
      const matched = matchOpen(open, own.map(({ id, updated }, index) => ({ id, folder: folders[index], updated })))
      const childrenOf = familyOf(sessions)
      // A crash leaves a turn open for ever. Only an OpenCode that was there when it began can still be at it.
      const atWork = ({ busySince }: Session) => busySince !== undefined && started.some((since) => since <= busySince + SAME_TIME)

      return own.flatMap((session): SessionRecord[] => {
        const { id, directory: cwd, title, version, archived, promptCount, lastPrompt, toolsUsed, models, samples } = session
        const children = childrenOf(id)
        const all = [session, ...children]
        const usage = usageOf(all)
        // Opened, and closed before anything was asked.
        if (!promptCount && !usage) return []
        const updated = Math.max(...all.map((each) => each.updated))
        const working = all.filter(atWork)
        const running = matched.has(id) || working.length > 0
        const turn = working.some(({ question }) => question) ? 'waiting' : working.length ? 'working' : 'ready'
        return [{
          nativeId: id,
          title: title && !NO_NAME.test(title) ? title : undefined,
          cwd,
          createdAt: isoTime(session.created), updatedAt: isoTime(updated),
          status: running ? 'running' : Date.now() - updated < IDLE_FOR ? 'idle' : 'ended',
          where: matched.has(id) ? 'terminal' : undefined,
          turn: running ? turn : undefined,
          doing: turn === 'working' ? (atWork(session) ? session.doing : 'helpers') : undefined,
          kind: 'coding',
          lastPrompt, promptCount, toolsUsed, models,
          agentTypes: [...new Set(children.map(typeOf))],
          agentVersion: version || undefined,
          ...(samples.length
            ? { context: { peak: Math.max(...samples.map(({ tokens }) => tokens)), initial: samples[0].tokens, estimated: false } }
            : { contextMissing: 'not-recorded' as const }),
          usage,
          daily: dailyOf(all),
          threads: threadsOf(session, children, running, atWork),
          badges: archived ? ['ARCHIVED'] : [],
          continueCommand: resumeCommand(id),
        }]
      })
    },

    async detail(id: string) {
      const sessions = await readSessions()
      const session = sessions.get(id)
      if (!session) return null
      const { prompts, samples, compactions, files } = await session.database.activity(id)
      return {
        userMessages: prompts,
        // The size of the model's window isn't recorded, so there is no share of it.
        tokenHistory: samples.map((sample) => ({ ...sample, utilisation: 0 })),
        compactions: compactions.map(({ timestamp, forced, summary }) => ({ timestamp, triggerUtilisation: 0, forced, summary })),
        filesModified: files,
        subagents: familyOf(sessions)(id).map((child) => ({
          agentId: child.id, type: typeOf(child), description: child.title ?? undefined, model: child.models.at(-1),
          peakTokens: Math.max(0, ...child.samples.map(({ tokens }) => tokens)), outputTokens: usageOf([child])?.outputTokens ?? 0, toolCalls: child.tools.count,
        })),
      }
    },

    async revealRoots(id: string) {
      const session = (await readSessions()).get(id)
      return session ? [session.directory] : []
    },
  } satisfies PlatformRuntime
}

const isoTime = (ms: number) => new Date(ms).toISOString()
const typeOf = ({ agent }: Session) => agent || 'agent'

/** Finds the subagents of a session, and theirs, oldest first. */
function familyOf(sessions: Map<string, Stored>) {
  const children = new Map<string, Stored[]>()
  for (const session of [...sessions.values()].sort((a, b) => a.created - b.created)) {
    if (session.parentId) children.set(session.parentId, [...children.get(session.parentId) ?? [], session])
  }
  return (id: string): Stored[] => {
    const found = new Set<Stored>()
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

/** OpenCode's own totals, because they also have what it used for itself, such as to find a name. */
function usageOf(sessions: Session[]): SessionUsage | undefined {
  const total = (of: (session: Session) => number) => sessions.reduce((sum, session) => sum + of(session), 0)
  const models = new Map<string, SessionUsage['byModel'][number]>()
  for (const each of sessions.flatMap(({ byModel }) => byModel)) {
    const before = models.get(each.model)
    models.set(each.model, before ? {
      ...before, ...(before.costUSD || each.costUSD ? { costUSD: (before.costUSD ?? 0) + (each.costUSD ?? 0) } : {}),
      inputTokens: before.inputTokens + each.inputTokens, outputTokens: before.outputTokens + each.outputTokens,
      cacheReadTokens: before.cacheReadTokens + each.cacheReadTokens, cacheCreationTokens: before.cacheCreationTokens + each.cacheCreationTokens,
    } : each)
  }
  const cost = total((session) => session.cost)
  const tokens = { inputTokens: total(({ input }) => input), outputTokens: total(({ output }) => output), cacheReadTokens: total(({ cacheRead }) => cacheRead), cacheCreationTokens: total(({ cacheWrite }) => cacheWrite) }
  if (!Object.values(tokens).some(Boolean)) return undefined
  // A model without a price costs 0 there, which isn't the same as free.
  return { ...(cost ? { totalCostUSD: cost } : {}), ...tokens, byModel: [...models.values()].sort((a, b) => b.outputTokens - a.outputTokens) }
}

function dailyOf(sessions: Session[]): SessionRecord['daily'] {
  const days = new Map<string, { inputTokens: number; outputTokens: number }>()
  for (const { date, inputTokens = 0, outputTokens = 0 } of sessions.flatMap(({ daily }) => daily)) {
    const before = days.get(date) ?? { inputTokens: 0, outputTokens: 0 }
    days.set(date, { inputTokens: before.inputTokens + inputTokens, outputTokens: before.outputTokens + outputTokens })
  }
  return [...days].map(([date, tokens]) => ({ date, ...tokens })).sort((a, b) => a.date.localeCompare(b.date))
}

function threadsOf({ tools, files, filesAt, skills }: Session, children: Session[], open: boolean, atWork: (session: Session) => boolean): ThreadRecord[] {
  const thread = (id: string, kind: ThreadRecord['kind'], label: string, { count, lastAt }: Uses): ThreadRecord =>
    ({ id, kind, label, count, lastAt, running: open && lastAt !== undefined && Date.now() - Date.parse(lastAt) < BUSY_FOR })
  return [
    ...(tools.count ? [thread('tools', 'tools', 'Tools', tools)] : []),
    ...(files.length ? [thread('files', 'files', 'Files', { count: files.length, lastAt: filesAt })] : []),
    ...Object.entries(skills).map(([name, uses]) => thread(`skill:${name}`, 'skill', name, uses)),
    // The same ids as in the detail, so that a stream can lead to one.
    ...children.slice(-MAX_SUBAGENTS).map((child): ThreadRecord => ({ id: child.id, kind: 'subagent', label: typeOf(child), running: atWork(child), lastAt: isoTime(child.updated) })),
  ]
}
