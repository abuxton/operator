import fs from 'node:fs'
import path from 'node:path'
import type { PlatformRuntime, PluginContext, SessionDetail, SessionRecord, ThreadRecord } from '../../core/contract'
import { GrowingFiles } from '../../core/growing-files'
import { detectFolder, forEachLine, isPidAlive, mapWithConcurrency, type ForEachLine } from '../../core/session-files'
import { isProjectPrompt } from './lib/desktop/projects'
import { fileFingerprint, liveClaudeSessions, type Fingerprint } from './lib/files'
import { placeOf, resumeCommand, startedFrom } from './lib/resume'
import { dailyOf, listClaudeTranscripts, parseClaudeSubagents, readClaudeSubagents, transcriptReader, usageOf, type ParsedClaudeSession, type SubagentCache } from './lib/transcripts'

const AT_ONCE = 8
const IDLE_FOR = 10 * 60_000
/** A thread counts as running for this long after it last did something. */
const BUSY_FOR = 60_000
const MAX_SUBAGENTS = 20
/** The list is sent to the window whole, so a pasted file must not travel with it. `detail` has every prompt in full. */
const MAX_LAST_PROMPT = 2000

interface Options {
  /** Claude Code's data folder. */
  dir: string
  /** The same, if a terminal wouldn't look there by itself. */
  configDir?: string
  log: PluginContext['log']
  /** Told on every scan how many sessions couldn't be read. */
  unreadable?(count: number): void
  readLines?: ForEachLine
  /** Where to put the first prompt of each session that a claude.ai project started, for the desktop platform. */
  projectPrompts?: Map<string, string>
}
type Status = SessionRecord['status']
/** What a transcript says that doesn't depend on the time of day. Null when there is nothing in it to show. */
type Facts = { record: Omit<SessionRecord, 'status' | 'turn' | 'doing' | 'threads' | 'usage' | 'daily'>; spent: Pick<ParsedClaudeSession, 'counts' | 'sidechain' | 'costState'> } & Pick<ParsedClaudeSession, 'activity' | 'pending'> | null

/** Claude Code sessions, from the transcripts it keeps. Reads only. */
export function createCli({ dir, configDir, log, unreadable: tellUnreadable, readLines = forEachLine, projectPrompts }: Options) {
  const projects = path.join(dir, 'projects')
  const read = new Map<string, Fingerprint & { facts: Facts }>()
  const unreadable = new Set<string>()
  const agentTypes = new Map<string, string>()
  const subagents: SubagentCache = new Map()
  const growing = new GrowingFiles(readLines)

  /** The transcript as it is now, read again only if it changed. Undefined when it can't be read. */
  async function factsOf(id: string, file: string): Promise<Facts | undefined> {
    const now = await fileFingerprint(file)
    if (!now) return undefined
    const known = read.get(file)
    if (known && known.size === now.size && known.mtimeMs === now.mtimeMs) return known.facts
    const parsed = await growing.read(file, () => transcriptReader(id))
    if (!parsed) {
      if (!unreadable.has(file)) log('warn', `Could not read ${file}`)
      unreadable.add(file)
      return known?.facts
    }
    unreadable.delete(file)
    const first = parsed.userMessages[0]?.content
    if (first && isProjectPrompt(first)) projectPrompts?.set(id, first)
    const facts = toFacts(parsed, now.mtimeMs, configDir)
    read.set(file, { ...now, facts })
    return facts
  }

  async function subagentThreads(transcript: string, running: boolean): Promise<ThreadRecord[]> {
    const folder = path.join(transcript.replace(/\.jsonl$/, ''), 'subagents')
    const names = await fs.promises.readdir(folder).catch(() => [])
    const found = await Promise.all(names.filter((name) => /^agent-.+\.jsonl$/.test(name)).map(async (name) => {
      const file = path.join(folder, name)
      return { name, file, changed: (await fileFingerprint(file))?.mtimeMs ?? 0 }
    }))
    found.sort((a, b) => b.changed - a.changed)
    return Promise.all(found.slice(0, MAX_SUBAGENTS).map(async ({ name, file, changed }) => ({
      // The same id as in the detail, so that a stream can lead to it.
      id: name.slice('agent-'.length, -'.jsonl'.length),
      kind: 'subagent' as const,
      label: await agentType(file),
      running: running && Date.now() - changed < BUSY_FOR,
      lastAt: new Date(changed).toISOString(),
    })))
  }

  /** What a session and its subagents used. */
  async function spentBy(transcript: string, { counts, sidechain, costState }: NonNullable<Facts>['spent']): Promise<Pick<SessionRecord, 'usage' | 'daily'>> {
    const theirs = await readClaudeSubagents(transcript, readLines, subagents, growing)
    const all = [counts, ...(theirs.length ? theirs.map((each) => each.counts) : [sidechain])]
    return { usage: usageOf(costState, all), daily: dailyOf(all) }
  }

  async function agentType(transcript: string): Promise<string> {
    const known = agentTypes.get(transcript)
    if (known) return known
    try {
      const meta = JSON.parse(await fs.promises.readFile(transcript.replace(/\.jsonl$/, '.meta.json'), 'utf8'))
      if (typeof meta?.agentType === 'string' && meta.agentType) {
        agentTypes.set(transcript, meta.agentType)
        return meta.agentType
      }
    } catch { /* it has no description, or not yet */ }
    return 'Subagent'
  }

  /** A session's transcript. The one changed last, if two project folders have it. */
  async function find(id: string): Promise<string | undefined> {
    const files = (await listClaudeTranscripts(projects)).filter((transcript) => transcript.id === id).map(({ file }) => file)
    if (files.length < 2) return files[0]
    const changed = await Promise.all(files.map(async (file) => (await fileFingerprint(file))?.mtimeMs ?? 0))
    return files[changed.indexOf(Math.max(...changed))]
  }

  return {
    detect: () => detectFolder(dir, projects),

    async scan() {
      const transcripts = await listClaudeTranscripts(projects)
      const live = await liveClaudeSessions(path.join(dir, 'sessions'), isPidAlive)
      const here = new Set(transcripts.map(({ file }) => file))
      for (const file of read.keys()) if (!here.has(file)) read.delete(file)
      for (const file of subagents.keys()) if (!here.has(`${path.dirname(path.dirname(file))}.jsonl`)) subagents.delete(file)
      for (const file of unreadable) if (!here.has(file)) unreadable.delete(file)

      const records = await mapWithConcurrency(transcripts, AT_ONCE, async ({ id, file }): Promise<SessionRecord | null> => {
        const facts = await factsOf(id, file)
        if (!facts) return null
        const { record, activity, spent, pending } = facts
        const status: Status = !live ? 'unknown' : live.has(id) ? 'running'
          : Date.now() - Date.parse(record.updatedAt) < IDLE_FOR ? 'idle' : 'ended'
        const running = status === 'running'
        const turn = live?.get(id)
        const threads = [...activityThreads(activity, running), ...await subagentThreads(file, running)]
        return { ...record, ...await spentBy(file, spent), status, ...(turn && { turn }), ...(turn === 'working' && { doing: pending ?? 'thinking' }), threads }
      })
      growing.sweep()
      tellUnreadable?.(unreadable.size)
      const latest = new Map<string, SessionRecord>()
      for (const record of records) {
        const other = record && latest.get(record.nativeId)
        if (record && (!other || other.updatedAt < record.updatedAt)) latest.set(record.nativeId, record)
      }
      return [...latest.values()]
    },

    async detail(id: string): Promise<SessionDetail | null> {
      const file = await find(id)
      if (!file) return null
      const [parsed, found] = await Promise.all([
        growing.read(file, () => transcriptReader(id)), parseClaudeSubagents(file, readLines, subagents, growing),
      ])
      if (!parsed) throw new Error('This transcript could not be read.')
      const { userMessages, tokenHistory, compactions, filesModified } = parsed
      return { userMessages, tokenHistory, compactions, filesModified, subagents: found }
    },

    async revealRoots(id: string) {
      const file = await find(id)
      if (!file) return []
      const cwd = (await factsOf(id, file))?.record.cwd
      return [...(cwd ? [cwd] : []), path.dirname(file)]
    },
  } satisfies PlatformRuntime
}

function toFacts(parsed: ParsedClaudeSession, changed: number, configDir?: string): Facts {
  const { id, userMessages, peakTokens, activity, counts, sidechain, costState } = parsed
  // Some hold only settings, such as a start that was given up.
  if (!userMessages.length && !peakTokens) return null
  const written = parsed.updatedAt ? Date.parse(parsed.updatedAt) : 0
  const lastPrompt = parsed.lastPrompt ?? userMessages.at(-1)?.content
  return {
    activity,
    pending: parsed.pending,
    spent: { counts, sidechain, costState },
    record: {
      nativeId: id,
      where: parsed.lastEntrypoint === undefined ? undefined : placeOf(parsed.lastEntrypoint),
      title: parsed.title,
      cwd: parsed.cwd || undefined,
      branch: parsed.branch,
      createdAt: parsed.createdAt ?? new Date(changed).toISOString(),
      updatedAt: new Date(Math.max(written, changed)).toISOString(),
      kind: parsed.agentTypes.some((type) => /review/i.test(type)) ? 'review' : 'coding',
      lastPrompt: lastPrompt && lastPrompt.length > MAX_LAST_PROMPT ? `${lastPrompt.slice(0, MAX_LAST_PROMPT)}…` : lastPrompt,
      promptCount: userMessages.length,
      toolsUsed: parsed.toolsUsed,
      agentTypes: parsed.agentTypes,
      models: parsed.models,
      agentVersion: parsed.claudeVersion,
      ...(peakTokens
        ? { context: { peak: peakTokens, initial: parsed.initialTokens, window: parsed.contextWindow, estimated: parsed.contextWindowEstimated } }
        : { contextMissing: 'not-recorded' as const }),
      badges: [...new Set(parsed.entrypoints.map(startedFrom).filter((place) => place !== undefined))],
      continueCommand: resumeCommand({ id, cwd: parsed.cwd, configDir }),
    },
  }
}

function activityThreads({ tools, files, skills }: ParsedClaudeSession['activity'], running: boolean): ThreadRecord[] {
  const thread = (id: string, kind: ThreadRecord['kind'], label: string, { count, lastAt }: { count: number; lastAt?: string }) =>
    ({ id, kind, label, running: running && lastAt !== undefined && Date.now() - Date.parse(lastAt) < BUSY_FOR, count, lastAt })
  return [
    ...(tools.count ? [thread('tools', 'tools', 'Tools', tools)] : []),
    ...(files.count ? [thread('files', 'files', 'Files', files)] : []),
    ...skills.map((skill) => thread(`skill:${skill.name}`, 'skill', skill.name, skill)),
  ]
}
