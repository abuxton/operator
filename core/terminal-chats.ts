import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import type { PluginContext, SessionRecord } from './contract'
import { isSame, trackProcesses, type Place, type Process } from './process-watch'

const KEEP_FOR = 30 * 24 * 60 * 60_000

const chat = z.object({
  pid: z.number().int().positive(),
  startedAt: z.iso.datetime(),
  lastSeenAt: z.iso.datetime(),
  ended: z.boolean(),
  title: z.string(),
  model: z.string().optional(),
  folder: z.string().optional(),
})
type Chat = z.infer<typeof chat>

interface Options {
  /** The chat that a command line opens, if it opens one. Give back nothing that the person may have typed as a prompt. */
  match(command: string): { title: string; model?: string } | undefined
  /** Operator's own folder for the plugin. */
  dataDir: string
  log: PluginContext['log']
  /** How to look at the computer: `readProcesses` and `placeOf` from process-watch. */
  system: { processes(): Promise<Process[]>; placeOf(pid: number): Promise<Place> }
  now?(): number
}

const idOf = ({ pid, startedAt }: Chat) => `run-${pid}-${Date.parse(startedAt) / 1000}`

/** Chats of a terminal program that keeps no record of them: seen while they are open, and remembered for 30 days. */
export function createTerminalChats({ match, dataDir, log, system, now = Date.now }: Options) {
  const file = path.join(dataDir, 'chats.json')
  let chats: Chat[] | undefined
  let saved = ''
  let saveFailed = false
  /** Looked at, and not chats. */
  let others: Process[] = []
  let busy: Promise<SessionRecord[]> | undefined

  const load = async (): Promise<Chat[]> => {
    try {
      saved = await fs.promises.readFile(file, 'utf8')
      return z.array(chat).parse(JSON.parse(saved))
    } catch {
      return []
    }
  }

  /** Writes what changed, whole or not at all. */
  async function save(): Promise<void> {
    const text = JSON.stringify(chats)
    if (text === saved) return
    try {
      await fs.promises.mkdir(dataDir, { recursive: true })
      await fs.promises.writeFile(`${file}.tmp`, text)
      await fs.promises.rename(`${file}.tmp`, file)
      saved = text
      saveFailed = false
    } catch (error) {
      if (!saveFailed) log('warn', `Could not save the chats seen: ${(error as Error).message}`)
      saveFailed = true
    }
  }

  async function look(): Promise<SessionRecord[]> {
    const known = chats ??= await load()
    const inTerminals = (await system.processes()).filter(({ terminal }) => terminal)
    others = others.filter((other) => inTerminals.some((process) => isSame(process, other)))
    const open = await Promise.all(inTerminals.map(async (process) => {
      const found = match(process.command)
      if (!found || others.some((other) => isSame(process, other))) return []
      const { pid, startedAt } = process
      // Its folder is asked for once.
      if (known.some((before) => isSame(process, before))) return [{ pid, startedAt, ...found }]
      const { folder, atTerminal } = await system.placeOf(pid)
      if (atTerminal !== false) return [{ pid, startedAt, ...found, folder }]
      others.push(process)
      return []
    }))
    const at = now()
    chats = trackProcesses(known, open.flat(), new Date(at).toISOString())
      .filter(({ lastSeenAt }) => at - Date.parse(lastSeenAt) <= KEEP_FOR)
    await save()
    return chats.map(recordOf)
  }

  return {
    scan: () => busy ??= look().finally(() => { busy = undefined }),
    async revealRoots(nativeId: string): Promise<string[]> {
      const folder = (chats ??= await load()).find((each) => idOf(each) === nativeId)?.folder
      return folder ? [folder] : []
    },
  }
}

const recordOf = (each: Chat): SessionRecord => ({
  nativeId: idOf(each),
  title: each.title,
  ...(each.folder ? { cwd: each.folder } : {}),
  createdAt: each.startedAt,
  // When it was last seen open: what happens in it can't be seen.
  updatedAt: each.lastSeenAt > each.startedAt ? each.lastSeenAt : each.startedAt,
  status: each.ended ? 'ended' : 'running',
  kind: 'chat',
  promptCount: 0,
  toolsUsed: [],
  agentTypes: [],
  models: each.model ? [each.model] : [],
  contextMissing: 'not-recorded',
  badges: ['CLI'],
})
