import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { PlatformError, type PlatformRuntime, type PluginContext, type SessionRecord } from '../../core/contract'
import type { Place, Process } from '../../core/process-watch'
import { createSavedJson } from '../../core/saved-json'
import { parseChat, type SavedChat } from './transcript'

/** The list is sent to the window whole. `detail` has every prompt in full. */
const MAX_LAST_PROMPT = 2000
/** What may follow `--resume`, so it can't start with a dash. */
const SAFE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,199}$/

const hash = (name: string) => createHash('sha256').update(name).digest('hex').slice(0, 32)

/** fm names a chat after what it is about, so a name can hold anything. One that can't be an id gets its hash. */
export const idOf = (name: string) => (SAFE_NAME.test(name) ? name : `chat-${hash(name)}`)

/**
 * Whether a command line is an open `fm chat`, and which saved chat it was told to open: one by name, or the latest. Nothing else leaves here,
 * because the rest can be the person's own instructions.
 */
export function chatIn(command: string): { resumed?: string; continues?: true } | undefined {
  const args = /^(?:\/(?:[^ ]+\/)*)?fm chat((?: .*)?)$/s.exec(command)?.[1].split(/ (?:-i|--instructions)(?=[ =]|$)/)[0]
  if (args === undefined || / (?:-h|--help)(?= |$)/.test(args)) return undefined
  const resumed = / (?:-r|--resume)[ =]([^ ]+)/.exec(args)?.[1]
  if (resumed) return { resumed }
  return / --continue(?= |$)/.test(args) ? { continues: true } : {}
}

/** What fm doesn't record. It is kept under the hash of the chat's name, because that name says what the chat is about. */
const remembered = z.record(z.string(), z.object({ createdAt: z.iso.datetime(), folder: z.string().optional() }))

interface Options {
  /** fm's own folder. */
  dir: string
  /** Operator's own folder for this plugin. */
  dataDir: string
  /** Whether fm itself looks for its chats in `dir`. */
  resumable: boolean
  log: PluginContext['log']
  /** Told on every scan how many chats couldn't be read. */
  unreadable(count: number): void
  system: { processes(): Promise<Process[]>; placeOf(pid: number): Promise<Place> }
}

interface Chat extends SavedChat { mtimeMs: number; madeAt: number }
interface OpenChat { pid: number; startedAt: string; folder?: string; resumed?: string; continues?: true }

const runId = ({ pid, startedAt }: OpenChat) => `run-${pid}-${Date.parse(startedAt) / 1000}`

/** The chats that Apple's `fm chat` saves, one file each. Reads only. */
export function createFm({ dir, dataDir, resumable, log, unreadable, system }: Options) {
  const sessions = path.join(dir, 'sessions')
  const memory = createSavedJson({ file: path.join(dataDir, 'chats.json'), schema: remembered, empty: {}, log })
  let memories: z.infer<typeof remembered> | undefined
  /** What was made of each file, by the chat's name. A file is read again only when its size or time changes. */
  const known = new Map<string, { size: number; mtimeMs: number; chat?: Chat }>()
  /** Where each open chat runs, which is asked once. */
  let places = new Map<string, Place>()
  /** The open chats of the last scan that have no file yet. */
  let unsaved: OpenChat[] = []
  let blind = false

  const namesOf = async () => (await fs.promises.readdir(sessions))
    .filter((file) => file.endsWith('.json') && !file.startsWith('.')).map((file) => file.slice(0, -'.json'.length))

  /** Undefined when it can't be read. One that is half written now is still what it was before. */
  async function read(name: string): Promise<Chat | undefined> {
    const file = path.join(sessions, `${name}.json`)
    try {
      const { size, mtimeMs, birthtimeMs } = await fs.promises.stat(file)
      const before = known.get(name)
      if (before?.size === size && before.mtimeMs === mtimeMs) return before.chat
      const parsed = parseChat(await fs.promises.readFile(file, 'utf8'))
      if (!parsed && !before?.chat) log('warn', `Could not read ${file}`)
      const chat = parsed ? { ...parsed, mtimeMs, madeAt: birthtimeMs > 0 ? Math.min(birthtimeMs, mtimeMs) : mtimeMs } : before?.chat
      known.set(name, { size, mtimeMs, chat })
      return chat
    } catch {
      // It went away or is locked, so ask again next time.
      known.delete(name)
      return undefined
    }
  }

  /** Every `fm chat` at a terminal. Undefined when the running programs can't be listed. */
  async function openChats(): Promise<OpenChat[] | undefined> {
    let running: Process[]
    try {
      running = (await system.processes()).filter(({ terminal }) => terminal)
      blind = false
    } catch {
      if (!blind) log('warn', "Operator couldn't list the running programs, so it doesn't know which chats are open.")
      blind = true
      return undefined
    }
    const seen = new Map<string, Place>()
    const open = await Promise.all(running.map(async ({ pid, startedAt, command }) => {
      const found = chatIn(command)
      if (!found) return []
      const each = { pid, startedAt, ...found }
      const place = places.get(runId(each)) ?? await system.placeOf(pid)
      seen.set(runId(each), place)
      return place.atTerminal === false ? [] : [{ ...each, folder: place.folder }]
    }))
    places = seen
    return open.flat()
  }

  return {
    async detect() {
      const found = await namesOf().catch((error: NodeJS.ErrnoException) => error.code)
      if (Array.isArray(found) && found.length) return { available: true }
      if (found === 'EACCES' || found === 'EPERM') return { available: false, reason: `Operator isn't allowed to read ${sessions}` }
      return { available: false, problem: fs.existsSync(dir) ? 'no-data' as const : 'not-installed' as const, reason: `It looked in ${dir}` }
    },

    async scan() {
      const names = await namesOf().catch(() => { throw new Error(`Operator couldn't read ${sessions}`) })
      for (const name of known.keys()) if (!names.includes(name)) known.delete(name)
      const chats = new Map<string, Chat>()
      // One at a time, so that a big folder doesn't fill the memory.
      for (const name of names) {
        const chat = await read(name)
        if (chat) chats.set(name, chat)
      }
      unreadable(names.length - chats.size)
      if (names.length && !chats.size) throw new PlatformError('unreadable', `None of the ${names.length} files in ${sessions} could be read.`)

      const open = await openChats()
      const { running, folders, without } = matchOpen(chats, open ?? [])
      unsaved = without

      const before = memories ?? await memory.load()
      memories = Object.fromEntries(names.flatMap((name) => {
        const [key, chat] = [hash(name), chats.get(name)]
        const old = before[key]
        // One that can't be read now may be readable again later.
        if (!chat) return old ? [[key, old]] : []
        // A file that is written again can look new.
        const createdAt = new Date(Math.min(chat.madeAt, old ? Date.parse(old.createdAt) : Infinity)).toISOString()
        const folder = folders.get(name) ?? old?.folder
        return [[key, { createdAt, ...(folder && { folder }) }]]
      }))
      await memory.save(memories)

      return [
        ...[...chats].map(([name, chat]) => recordOf(name, chat, {
          ...memories![hash(name)], resumable, status: !open ? 'unknown' : running.has(name) ? 'running' : 'ended',
        })),
        ...unsaved.map(unsavedRecord),
      ]
    },

    async detail(id: string) {
      const name = [...known.keys()].find((each) => idOf(each) === id) ?? (SAFE_NAME.test(id) ? id : undefined)
      const isUnsaved = unsaved.some((each) => runId(each) === id)
      const chat = name !== undefined && !isUnsaved ? await read(name) : undefined
      if (!chat && !isUnsaved) return null
      return {
        userMessages: (chat?.prompts ?? []).map((content) => ({ content, ...(chat?.model && { model: chat.model }) })),
        // fm doesn't record these.
        tokenHistory: [],
        compactions: [],
        filesModified: [],
      }
    },

    async revealRoots(id: string) {
      const name = [...known.keys()].find((each) => idOf(each) === id)
      const folder = name === undefined ? unsaved.find((each) => runId(each) === id)?.folder : memories?.[hash(name)]?.folder
      return folder ? [folder] : []
    },
  } satisfies PlatformRuntime
}

const newestFirst = ([, a]: [string, Chat], [, b]: [string, Chat]) => b.mtimeMs - a.mtimeMs

/**
 * Which saved chats are open. Only a resumed one is named in its command. For the others nothing says which it is, so
 * each open `fm chat` counts as the newest chat that changed since it started. One opened with `--continue` is the newest
 * of all until then. fm doesn't document what it takes for the latest, so that gives no folder.
 */
function matchOpen(chats: Map<string, Chat>, open: OpenChat[]) {
  const running = new Set<string>()
  const folders = new Map<string, string>()
  const others = open.filter(({ resumed, folder }) => {
    if (resumed === undefined || !chats.has(resumed)) return true
    running.add(resumed)
    if (folder) folders.set(resumed, folder)
    return false
  })
  const changedSince = ({ startedAt }: OpenChat) => [...chats]
    .filter(([name, { mtimeMs }]) => !running.has(name) && mtimeMs >= Date.parse(startedAt))
    .sort(newestFirst).map(([name]) => name)

  // A folder is only sure when there is one open chat and one file that it can have written.
  const only = open.length === 1 && others.length === 1 ? changedSince(others[0]) : []
  if (only.length === 1 && others[0].folder) folders.set(only[0], others[0].folder)

  // The latest to start has the fewest files to choose from, so it goes first.
  const without = others.sort((a, b) => b.startedAt.localeCompare(a.startedAt)).filter((each) => {
    const [newest] = changedSince(each)
    if (newest !== undefined) running.add(newest)
    return newest === undefined
  }).filter(({ continues }) => {
    const [latest] = continues ? [...chats].sort(newestFirst) : []
    if (latest) running.add(latest[0])
    return !latest
  })
  return { running, folders, without }
}

/** What fm records about no chat. */
const COMMON = { kind: 'chat', toolsUsed: [], agentTypes: [], contextMissing: 'not-recorded', badges: ['CLI'], where: 'terminal' } satisfies Partial<SessionRecord>

const recordOf = (
  name: string, { model, prompts, mtimeMs }: Chat,
  { createdAt, folder, resumable, status }: { createdAt: string; folder?: string; resumable: boolean; status: SessionRecord['status'] },
): SessionRecord => ({
  ...COMMON,
  nativeId: idOf(name),
  title: name,
  ...(folder && { cwd: folder }),
  createdAt,
  updatedAt: new Date(mtimeMs).toISOString(),
  status,
  ...(prompts.length && { lastPrompt: prompts.at(-1)!.slice(0, MAX_LAST_PROMPT) }),
  promptCount: prompts.length,
  models: model ? [model] : [],
  ...(resumable && SAFE_NAME.test(name) && { continueCommand: `fm chat --resume ${name}` }),
})

const unsavedRecord = (each: OpenChat): SessionRecord => ({
  ...COMMON,
  nativeId: runId(each),
  title: 'Open fm chat',
  ...(each.folder && { cwd: each.folder }),
  createdAt: each.startedAt,
  updatedAt: each.startedAt,
  status: 'running',
  promptCount: 0,
  models: [],
})
