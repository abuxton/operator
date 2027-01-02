import fs from 'node:fs'
import path from 'node:path'
import type { PlatformRuntime, PluginContext, SessionDetail, SessionRecord, ThreadRecord } from '../../core/contract'
import { detectFolder, FileCache, forEachLine, mapWithConcurrency, readText, type ForEachLine } from '../../core/session-files'
import { parseEvents, type ParsedEvents } from './lib/events'
import { logStart, mergeLogs, parseLog, type LogTokens } from './lib/logs'
import { isOpen } from './lib/open'
import { createSaved, parseGridwatch } from './lib/saved'
import { resolveTokens, type TokenStats } from './lib/tokens'
import { clientBadges, placeOf, parseRewindFiles, parseWorkspace, resumeCommand } from './lib/workspace'

const AT_ONCE = 8
const IDLE_FOR = 10 * 60_000
/** A thread counts as running for this long after it last did something. */
const BUSY_FOR = 60_000
const MAX_SUBAGENTS = 20
/** The list is sent to the window whole, so a pasted file must not travel with it. `detail` has every prompt in full. */
const MAX_LAST_PROMPT = 2000
/** Also what may follow `--resume=`. Leaves out Copilot's own folders, which start with a dot. */
const SESSION_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/

interface Options {
  /** Copilot's data folder. */
  dir: string
  /** The same, if a terminal wouldn't look there by itself. */
  home?: string
  /** Operator's own folder for this plugin. */
  dataDir: string
  log: PluginContext['log']
  /** Told on every scan how many sessions couldn't be read. */
  unreadable?(count: number): void
  readLines?: ForEachLine
}
/** What the list needs of a session's events. The prompts stay on disk. */
type Outline = Omit<ParsedEvents, 'prompts'> & { promptCount: number; lastPrompt?: string; research: boolean }
interface Logs { tokens: Map<string, LogTokens>; oldest?: number }

/** Copilot sessions, from the folders it keeps for them. Reads only, but for the token figures it saves in `dataDir`. */
export function createCli({ dir, home, dataDir, log, unreadable: tellUnreadable, readLines = forEachLine }: Options) {
  const sessions = path.join(dir, 'session-state')
  const logs = path.join(dir, 'logs')
  const cache = new FileCache()
  const saved = createSaved(dataDir)
  const unreadable = new Set<string>()

  const parseText = <T>(parse: (source: string) => T) => async (file: string) => {
    const source = await readText(file)
    return source === null ? null : { is: parse(source) }
  }

  async function readLogs(): Promise<Logs> {
    const names = await fs.promises.readdir(logs).catch(() => [])
    const found = names.map((name) => ({ name, start: logStart(name) }))
      .filter((entry): entry is { name: string; start: number } => entry.start !== undefined)
      .sort((a, b) => a.start - b.start)
    const parsed = await mapWithConcurrency(found, AT_ONCE, ({ name, start }) =>
      cache.read(path.join(logs, name), (file) => parseLog(file, start, readLines)))
    return { tokens: mergeLogs(parsed.flatMap(({ value }) => value ?? [])), oldest: found[0]?.start }
  }

  async function outlineOf(file: string): Promise<Outline | null> {
    const parsed = await parseEvents(file, readLines)
    if (!parsed) return null
    const { prompts, ...rest } = parsed
    const last = prompts.at(-1)?.content
    return {
      ...rest,
      promptCount: prompts.length,
      lastPrompt: last && last.length > MAX_LAST_PROMPT ? `${last.slice(0, MAX_LAST_PROMPT)}…` : last,
      research: prompts[0]?.content.startsWith('Researching: ') ?? false,
    }
  }

  /** The files Copilot could rewind, as older versions listed them. */
  const rewindFiles = async (folder: string) =>
    (await cache.read(path.join(folder, 'rewind-snapshots', 'index.json'), parseText(parseRewindFiles))).value?.is ?? []

  async function storedTokens(id: string) {
    return (await saved.all()).get(id)
      ?? (await cache.read(path.join(sessions, id, 'gridwatch.json'), parseText(parseGridwatch))).value?.is
  }

  async function recordOf(id: string, { tokens: logged, oldest }: Logs): Promise<SessionRecord | null> {
    const folder = path.join(sessions, id)
    const { value: workspace } = await cache.read(path.join(folder, 'workspace.yaml'), parseText(parseWorkspace))
    if (!workspace) return null
    const file = path.join(folder, 'events.jsonl')
    const { value: events, mtimeMs = 0, failed } = await cache.read(file, outlineOf)
    if (!failed) unreadable.delete(file)
    else if (!unreadable.has(file)) {
      log('warn', `Could not read ${file}`)
      unreadable.add(file)
    }
    if (!events) return null

    const tokens = resolveTokens({ log: logged.get(id), events: { ...events, prompts: [] }, stored: await storedTokens(id) })
    // Opened, and closed before anything was asked.
    if (!events.promptCount && !tokens.peak) return null
    if (tokens.from === 'log') await saved.keep(id, tokens)

    const { title, cwd, repository, branch, clients } = workspace.is
    const createdAt = workspace.is.createdAt ?? events.startedAt ?? new Date(mtimeMs).toISOString()
    // The workspace isn't always written again when the session goes on.
    const updated = Math.max(Date.parse(workspace.is.updatedAt ?? createdAt), mtimeMs)
    const status = await isOpen(folder) ? 'running' : Date.now() - updated < IDLE_FOR ? 'idle' : 'ended'
    const { turn, doing } = status === 'running' ? events : {}
    return {
      nativeId: id,
      where: placeOf(clients), turn, doing,
      title, cwd, repository, branch, createdAt, status,
      updatedAt: new Date(updated).toISOString(),
      kind: events.research ? 'research' : events.agentTypes.includes('code-review') ? 'review' : 'coding',
      lastPrompt: events.lastPrompt,
      promptCount: events.promptCount,
      toolsUsed: events.toolsUsed,
      agentTypes: events.agentTypes,
      models: events.models,
      agentVersion: events.version,
      ...contextOf(tokens, oldest !== undefined && Date.parse(createdAt) < oldest),
      usage: events.usage,
      daily: events.daily,
      threads: threadsOf(events, new Set([...events.files, ...await rewindFiles(folder)]).size, status === 'running'),
      badges: clientBadges(clients),
      continueCommand: resumeCommand({ id, home }),
    }
  }

  return {
    detect: () => detectFolder(dir, sessions),

    async scan() {
      const entries = await fs.promises.readdir(sessions, { withFileTypes: true }).catch(() => [])
      const ids = entries.filter((entry) => entry.isDirectory() && SESSION_ID.test(entry.name)).map(({ name }) => name)
      const logged = await readLogs()
      const records = await mapWithConcurrency(ids, AT_ONCE, (id) => recordOf(id, logged))
      for (const file of unreadable) if (!ids.includes(path.basename(path.dirname(file)))) unreadable.delete(file)
      tellUnreadable?.(unreadable.size)
      cache.sweep()
      await saved.save().catch((error: Error) => log('warn', `Could not save token figures: ${error.message}`))
      return records.filter((record) => record !== null)
    },

    async detail(id: string): Promise<SessionDetail | null> {
      const folder = path.join(sessions, id)
      const file = path.join(folder, 'events.jsonl')
      if (!SESSION_ID.test(id) || !fs.existsSync(file)) return null
      const events = await parseEvents(file, readLines)
      if (!events) throw new Error('This session could not be read.')
      const { history, compactions } = resolveTokens({ log: (await readLogs()).tokens.get(id), events })
      return {
        userMessages: events.prompts,
        tokenHistory: history,
        compactions,
        filesModified: [...new Set([...events.files, ...await rewindFiles(folder)])],
        subagents: events.subagents.map(({ agentId, type, description, model, peakTokens, outputTokens, toolCalls }) =>
          ({ agentId, type, description, model, peakTokens, outputTokens, toolCalls })),
      }
    },

    async revealRoots(id: string) {
      const folder = path.join(sessions, id)
      const source = SESSION_ID.test(id) ? await readText(path.join(folder, 'workspace.yaml')) : null
      if (source === null) return []
      const { cwd } = parseWorkspace(source)
      return [...(cwd ? [cwd] : []), folder]
    },
  } satisfies PlatformRuntime
}

function contextOf({ peak, initial, window, estimated }: TokenStats, beforeLogs: boolean): Pick<SessionRecord, 'context' | 'contextMissing'> {
  if (peak) return { context: { peak, initial, window, estimated } }
  return { contextMissing: beforeLogs ? 'pruned' : 'not-recorded' }
}

function threadsOf({ activity: { tools, files, skills }, subagents }: Outline, fileCount: number, open: boolean): ThreadRecord[] {
  const busy = (lastAt?: string) => open && lastAt !== undefined && Date.now() - Date.parse(lastAt) < BUSY_FOR
  return [
    ...(tools.count ? [{ id: 'tools', kind: 'tools' as const, label: 'Tools', running: busy(tools.lastAt), ...tools }] : []),
    ...(fileCount ? [{ id: 'files', kind: 'files' as const, label: 'Files', running: busy(files.lastAt), count: fileCount, lastAt: files.lastAt }] : []),
    ...skills.map(({ name, count, lastAt }) => ({ id: `skill:${name}`, kind: 'skill' as const, label: name, running: busy(lastAt), count, lastAt })),
    // The same ids as in the detail, so that a stream can lead to one.
    ...subagents.filter(({ agentId }) => agentId.length <= 200).slice(-MAX_SUBAGENTS).map(({ agentId, type, running, lastAt }) =>
      ({ id: agentId, kind: 'subagent' as const, label: type, running: open && running, lastAt })),
  ]
}
