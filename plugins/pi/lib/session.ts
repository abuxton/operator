import type { SessionDetail, SessionRecord, SessionUsage } from '../../../core/contract'
import type { LineReader } from '../../../core/growing-files'
import { isoTime } from '../../../core/session-files'
import { localDay } from '../../../core/stats'

// The form is in Pi's own docs, session-format.md and message-types.md (1.12.0, read on 2027-01-02).

export interface Uses { count: number; lastAt?: string }
type Model = SessionUsage['byModel'][number]
type Tokens = Omit<Model, 'model'>

/** What one session's file says. */
export interface Session {
  id: string
  cwd?: string
  title?: string
  startedAt: string
  prompts: SessionDetail['userMessages']
  /** The models that answered. */
  models: string[]
  total?: Tokens
  byModel: Model[]
  daily: NonNullable<SessionRecord['daily']>
  /** How many tokens the context held after each answer. The model is `provider/model`, because two providers can use the same name. */
  samples: { timestamp: string; tokens: number; model: string }[]
  compactions: { timestamp: string; before: number; model?: string; summary?: string }[]
  toolsUsed: string[]
  tools: Uses
  files: string[]
  filesAt?: string
  skills: Record<string, Uses>
  /** When its turn began, if it is open. Whether anything still works on it is for the caller to find out. */
  busySince?: string
  doing: NonNullable<SessionRecord['doing']>
}

type Json = Record<string, unknown>
const object = (value: unknown): Json => (typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Json : {})
const text = (value: unknown) => (typeof value === 'string' && value ? value : undefined)
const number = (value: unknown) => (typeof value === 'number' && value > 0 ? value : 0)
const list = (value: unknown): Json[] => (Array.isArray(value) ? value.map(object) : [])

const EDITS = ['edit', 'write']
const DOING: Record<string, Session['doing']> = { read: 'reading', grep: 'reading', find: 'reading', ls: 'reading', edit: 'editing', write: 'editing', bash: 'running', powershell: 'running' }
/** What Pi makes of `/skill:name` and the words after it. */
const SKILL = /^<skill name="([^"]+)" location="[^"]*">\n[\s\S]*?\n<\/skill>(?:\n\n([\s\S]+))?$/
/** The model uses a skill by reading it. */
const SKILL_FILE = /([^\\/]+)[\\/]SKILL\.md$/

const textOf = (content: unknown) => (typeof content === 'string' ? content : list(content).flatMap((part) => (part.type === 'text' ? text(part.text) ?? [] : [])).join('\n'))

const add = (to: Tokens | undefined, more: Tokens): Tokens => ({
  ...(to?.costUSD || more.costUSD ? { costUSD: (to?.costUSD ?? 0) + (more.costUSD ?? 0) } : {}),
  inputTokens: (to?.inputTokens ?? 0) + more.inputTokens, outputTokens: (to?.outputTokens ?? 0) + more.outputTokens,
  cacheReadTokens: (to?.cacheReadTokens ?? 0) + more.cacheReadTokens, cacheCreationTokens: (to?.cacheCreationTokens ?? 0) + more.cacheCreationTokens,
})

/** Reads a session line by line. Undefined while there is no session in it. */
export function readSession(): LineReader<Session | undefined> {
  let head: { id: string; cwd?: string; startedAt: string } | undefined
  let title: string | undefined
  let total: Tokens | undefined
  const prompts: Session['prompts'] = []
  const samples: Session['samples'] = []
  const compactions: Session['compactions'] = []
  const models = new Map<string, Model>()
  const days = new Map<string, { inputTokens: number; outputTokens: number }>()
  const answering = new Set<string>()
  const toolsUsed = new Set<string>()
  const tools: Uses = { count: 0 }
  const files = new Set<string>()
  let filesAt: string | undefined
  const skills = new Map<string, Uses>()
  /** The tools that the last answer asked for, without a result yet. */
  let pending = new Map<string, { name: string; file?: string }>()
  let askedAt: string | undefined
  let working = false

  const usesSkill = (name: string, at: string) => skills.set(name, { count: (skills.get(name)?.count ?? 0) + 1, lastAt: at })
  const count = (at: string, value: unknown, model?: string) => {
    const usage = object(value)
    const costUSD = number(object(usage.cost).total)
    const tokens: Tokens = { ...(costUSD ? { costUSD } : {}), inputTokens: number(usage.input), outputTokens: number(usage.output), cacheReadTokens: number(usage.cacheRead), cacheCreationTokens: number(usage.cacheWrite) }
    const read = tokens.inputTokens + tokens.cacheReadTokens + tokens.cacheCreationTokens
    if (!read && !tokens.outputTokens) return 0
    total = add(total, tokens)
    if (model) models.set(model, { model, ...add(models.get(model), tokens) })
    const day = days.get(localDay(at))
    days.set(localDay(at), { inputTokens: (day?.inputTokens ?? 0) + read, outputTokens: (day?.outputTokens ?? 0) + tokens.outputTokens })
    return read + tokens.outputTokens
  }

  const messages: Record<string, (message: Json, at: string) => void> = {
    user(message, at) {
      const content = textOf(message.content)
      const [, skill, rest] = SKILL.exec(content) ?? []
      if (skill) usesSkill(skill, at)
      const typed = skill ? `/skill:${skill}${rest ? ` ${rest}` : ''}` : content
      if (typed.trim()) prompts.push({ content: typed, timestamp: at })
      askedAt = at
      working = true
      pending = new Map()
    },
    assistant(message, at) {
      const model = text(message.model)
      if (model) answering.add(model)
      const tokens = count(at, message.usage, model)
      if (tokens && model) samples.push({ timestamp: at, tokens, model: `${text(message.provider) ?? ''}/${model}` })
      working = message.stopReason === 'toolUse'
      pending = new Map()
      for (const { type, id, name: called, arguments: given } of list(message.content)) {
        const name = text(called)
        if (type !== 'toolCall' || !name) continue
        const file = text(object(given).path)
        toolsUsed.add(name)
        tools.count++
        tools.lastAt = at
        const [, skill] = (name === 'read' && file && SKILL_FILE.exec(file)) || []
        if (skill) usesSkill(skill, at)
        if (working) pending.set(String(id), { name, file: EDITS.includes(name) ? file : undefined })
      }
    },
    toolResult(message, at) {
      const call = pending.get(String(message.toolCallId))
      pending.delete(String(message.toolCallId))
      if (!call?.file || message.isError) return
      files.add(call.file)
      filesAt = at
    },
  }

  return {
    line(line) {
      let entry: Json
      try { entry = object(JSON.parse(line)) } catch { return }
      const at = isoTime(entry.timestamp)
      if (!head) {
        const id = text(entry.id)
        if (entry.type === 'session' && id && at) head = { id, cwd: text(entry.cwd), startedAt: at }
        return
      }
      // The name comes along into a fork. An empty one takes it away.
      if (entry.type === 'session_info') title = text(entry.name)
      // A fork begins with the other session's entries, and their times.
      if (!at || at < head.startedAt) return
      if (entry.type === 'message') {
        const message = object(entry.message)
        const role = text(message.role)
        if (role && Object.hasOwn(messages, role)) messages[role](message, at)
      }
      if (entry.type === 'usage') count(at, entry.usage, text(entry.model))
      if (entry.type === 'compaction' || entry.type === 'branch_summary') count(at, entry.usage)
      if (entry.type === 'compaction') compactions.push({ timestamp: at, before: number(entry.tokensBefore), model: samples.at(-1)?.model, summary: text(entry.summary) })
    },
    result() {
      if (!head) return undefined
      const now = [...pending.values()].at(-1)
      return {
        ...head, title, prompts: [...prompts], models: [...answering], total, byModel: [...models.values()],
        daily: [...days].map(([date, tokens]) => ({ date, ...tokens })).sort((a, b) => a.date.localeCompare(b.date)),
        samples: [...samples], compactions: [...compactions], toolsUsed: [...toolsUsed], tools: { ...tools }, files: [...files], filesAt,
        skills: Object.fromEntries(skills), busySince: working ? askedAt : undefined, doing: now ? DOING[now.name] ?? 'tool' : 'thinking',
      }
    },
  }
}

/** How much each model can hold, by `provider/model`, from the list that Pi downloads. */
export function readWindows(content: string): Map<string, number> {
  const windows = new Map<string, number>()
  let providers: Json
  try { providers = object(JSON.parse(content)) } catch { return windows }
  for (const [provider, { models }] of Object.entries(providers).map(([name, value]) => [name, object(value)] as const)) {
    for (const { id, contextWindow } of list(models)) if (text(id) && number(contextWindow)) windows.set(`${provider}/${id}`, number(contextWindow))
  }
  return windows
}
