import fs from 'node:fs'
import path from 'node:path'
import type { PlatformRuntime, PluginContext, SessionRecord, SessionUsage, ThreadRecord } from '../../core/contract'
import { GrowingFiles } from '../../core/growing-files'
import { matchOpen } from '../../core/open-programs'
import { detectFolder, FileCache, mapWithConcurrency, readText } from '../../core/session-files'
import { findOpen, type System } from './lib/open'
import { readSession, readWindows, type Session, type Uses } from './lib/session'

const AT_ONCE = 8
const IDLE_FOR = 10 * 60_000
/** A thread counts as running for this long after it last did something. */
const BUSY_FOR = 60_000
/** How long an open turn counts without a sign of life. One command can take long, but a crash leaves the turn open for ever. */
const QUIET_FOR = 60 * 60_000
/** Linux can be a second or so off about when a program started. */
const SAME_TIME = 2000
/** The list is sent to the window whole, so a pasted file must not travel with it. `detail` has every prompt in full. */
const MAX_LAST_PROMPT = 2000
const FILE = /^[\dTZ-]+_([A-Za-z0-9][\w.-]*)\.jsonl$/

interface Options {
  /** Pi's folder. */
  dir: string
  /** The folder with its sessions. */
  sessions: string
  /** Pi's folder again, if a terminal wouldn't look there by itself. */
  home?: string
  log: PluginContext['log']
  system: System
  platform?: NodeJS.Platform
  /** Told on every scan how many sessions couldn't be read. */
  unreadable?(count: number): void
}
/** What the list needs of a session. The prompts stay on disk. */
type Outline = Omit<Session, 'prompts'> & { promptCount: number; lastPrompt?: string }

/** Pi's sessions, from the files it writes for them. Only reads. */
export function createCli({ dir, sessions, home, log, system, platform = process.platform, unreadable: tellUnreadable }: Options) {
  const cache = new FileCache()
  const growing = new GrowingFiles()
  let unreadable = new Set<string>()

  async function filesOf(only?: string): Promise<string[]> {
    const names = await fs.promises.readdir(sessions, { recursive: true }).catch(() => [])
    return names.filter((name) => {
      const id = FILE.exec(path.basename(name))?.[1]
      return id !== undefined && (only === undefined || id === only)
    }).map((name) => path.join(sessions, name))
  }

  const outlineOf = async (file: string): Promise<{ outline?: Outline } | null> => {
    const session = await growing.read(file, readSession)
    if (!session) return session === null ? null : {}
    const { prompts, ...rest } = session
    const last = prompts.at(-1)?.content
    return { outline: { ...rest, promptCount: prompts.length, lastPrompt: last && last.length > MAX_LAST_PROMPT ? `${last.slice(0, MAX_LAST_PROMPT)}…` : last } }
  }

  const windowsOf = async () => (await cache.read(path.join(dir, 'models-store.json'), async (file) => {
    const content = await readText(file)
    return content === null ? null : readWindows(content)
  })).value ?? new Map<string, number>()

  /** The file of a session, and what it says. */
  async function find(id: string): Promise<{ file: string; session: Session } | undefined> {
    const file = (await filesOf(id)).at(-1)
    if (!file) return undefined
    const session = await growing.read(file, readSession)
    if (!session) throw new Error('This session could not be read.')
    return { file, session }
  }

  const quoted = (folder: string) => `'${folder.replaceAll("'", `'\\''`)}'`
  const resumeCommand = ({ id, cwd, file }: { id: string; cwd?: string; file: string }) => {
    // No way of quoting a path works in both of its shells. The id works in the session's own folder.
    if (platform === 'win32') return home ? undefined : `pi --session ${id}`
    // From another folder Pi opens it too, but then nothing tells which session that Pi belongs to.
    // A line break or a terminal code in a folder's name could run something as it is pasted.
    if (/\p{Cc}/u.test(`${home ?? ''}${cwd ?? ''}${file}`)) return undefined
    return `${cwd ? `cd ${quoted(cwd)} && ` : ''}${home ? `PI_CODING_AGENT_DIR=${quoted(home)} ` : ''}pi --session ${quoted(file)}`
  }

  return {
    detect: () => detectFolder(dir, sessions),

    async scan() {
      const [files, windows, { open, started }] = await Promise.all([
        filesOf(), windowsOf(),
        // Without this list nothing tells whether a session is open.
        findOpen(system).catch(() => ({ open: [], started: [] as number[] })),
      ])
      const read = await mapWithConcurrency(files, AT_ONCE, (file) => cache.read(file, outlineOf))
      const failed = new Set(files.filter((_, index) => read[index].failed || (read[index].value && !read[index].value.outline)))
      for (const file of failed) if (!unreadable.has(file)) log('warn', `Could not read ${file}`)
      unreadable = failed
      tellUnreadable?.(failed.size)
      cache.sweep()
      growing.sweep()

      const known = new Map<string, Outline & { file: string; updated: number }>()
      files.forEach((file, index) => {
        const { value, mtimeMs: updated = 0 } = read[index]
        // Opened, and closed before anything was asked. Or a copy of a file that is newer.
        if (!value?.outline || (!value.outline.promptCount && !value.outline.total) || (known.get(value.outline.id)?.updated ?? -1) >= updated) return
        known.set(value.outline.id, { ...value.outline, file, updated })
      })
      const own = [...known.values()]
      const folders = open.length ? await Promise.all(own.map(async ({ cwd }) => cwd && await fs.promises.realpath(cwd).catch(() => undefined))) : []
      const matched = matchOpen(open, own.map(({ id, updated }, index) => ({ id, folder: folders[index] || undefined, updated })))

      return own.map((session): SessionRecord => {
        const { id, file, updated, samples, busySince, models, toolsUsed, promptCount, lastPrompt, daily, cwd, title } = session
        const quiet = Date.now() - updated
        const began = Date.parse(busySince ?? '')
        const working = quiet < QUIET_FOR && started.some((since) => since <= began + SAME_TIME)
        const running = matched.has(id) || working
        const window = windows.get(samples.at(-1)?.model ?? '')
        return {
          nativeId: id, title, cwd,
          createdAt: session.startedAt, updatedAt: new Date(updated).toISOString(),
          status: running ? 'running' : quiet < IDLE_FOR ? 'idle' : 'ended',
          where: matched.has(id) ? 'terminal' : undefined,
          turn: running ? (working ? 'working' : 'ready') : undefined,
          doing: working ? session.doing : undefined,
          kind: 'coding',
          lastPrompt, promptCount, toolsUsed, models, agentTypes: [],
          ...(samples.length
            ? { context: { peak: Math.max(...samples.map(({ tokens }) => tokens)), initial: samples[0].tokens, window, estimated: window !== undefined } }
            : { contextMissing: 'not-recorded' as const }),
          usage: usageOf(session), daily, threads: threadsOf(session, running),
          continueCommand: resumeCommand(session),
        }
      })
    },

    async detail(id: string) {
      const [found, windows] = await Promise.all([find(id), windowsOf()])
      if (!found) return null
      const { prompts, samples, compactions, files } = found.session
      const share = (tokens: number, model = '') => (windows.has(model) ? Math.round((tokens / windows.get(model)!) * 1000) / 10 : 0)
      return {
        userMessages: prompts,
        tokenHistory: samples.map(({ timestamp, tokens, model }) => ({ timestamp, tokens, utilisation: share(tokens, model) })),
        // Pi doesn't write down whether the person asked for it.
        compactions: compactions.map(({ timestamp, before, model, summary }) => ({ timestamp, triggerUtilisation: share(before, model), forced: false, summary })),
        filesModified: files,
        subagents: [],
      }
    },

    async revealRoots(id: string) {
      const found = await find(id)
      return found ? [...(found.session.cwd ? [found.session.cwd] : []), path.dirname(found.file)] : []
    },
  } satisfies PlatformRuntime
}

function usageOf({ total, byModel }: Pick<Session, 'total' | 'byModel'>): SessionUsage | undefined {
  if (!total) return undefined
  const { costUSD, ...tokens } = total
  return { ...(costUSD ? { totalCostUSD: costUSD } : {}), ...tokens, byModel: [...byModel].sort((a, b) => b.outputTokens - a.outputTokens) }
}

function threadsOf({ tools, files, filesAt, skills }: Outline, open: boolean): ThreadRecord[] {
  const thread = (id: string, kind: ThreadRecord['kind'], label: string, { count, lastAt }: Uses): ThreadRecord =>
    ({ id, kind, label, count, lastAt, running: open && lastAt !== undefined && Date.now() - Date.parse(lastAt) < BUSY_FOR })
  return [
    ...(tools.count ? [thread('tools', 'tools', 'Tools', tools)] : []),
    ...(files.length ? [thread('files', 'files', 'Files', { count: files.length, lastAt: filesAt })] : []),
    ...Object.entries(skills).map(([name, uses]) => thread(`skill:${name}`, 'skill', name, uses)),
  ]
}
