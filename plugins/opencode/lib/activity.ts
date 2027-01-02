import type { SessionDetail, SessionRecord, SessionUsage } from '../../../core/contract'
import { localDay } from '../../../core/stats'
import type { MessageRow, SessionRow, ToolRow } from './tables'

export interface Uses { count: number; lastAt?: string }
type Model = SessionUsage['byModel'][number]

/** What happened in one session, without its subagents. */
export interface Activity {
  prompts: SessionDetail['userMessages']
  models: string[]
  byModel: Model[]
  daily: NonNullable<SessionRecord['daily']>
  /** How many tokens the context held after each answer. */
  samples: { timestamp: string; tokens: number }[]
  compactions: { timestamp: string; before: number; forced: boolean; summary?: string }[]
  toolsUsed: string[]
  tools: Uses
  files: string[]
  filesAt?: string
  skills: Record<string, Uses>
  /** When its turn began, if it is open. Whether anything still works on it is for the caller to find out. */
  busySince: number | undefined
  /** It asked a question, and has no answer. */
  question: boolean
  doing: NonNullable<SessionRecord['doing']>
}

const QUESTIONS = ['question', 'plan_exit']
const EDITS = ['edit', 'write', 'patch', 'multiedit', 'apply_patch']
const DOING: Record<string, Activity['doing']> = {
  read: 'reading', glob: 'reading', grep: 'reading', list: 'reading', ...Object.fromEntries(EDITS.map((name) => [name, 'editing' as const])),
  shell: 'running', bash: 'running', subagent: 'helpers', task: 'helpers',
}
const UNDER_WAY = ['running', 'pending', 'streaming']

const isoTime = (ms: number) => new Date(ms).toISOString()

export function activityOf(session: SessionRow, messages: MessageRow[], tools: ToolRow[]): Activity {
  const prompts: Activity['prompts'] = []
  const samples: Activity['samples'] = []
  const compactions: Activity['compactions'] = []
  const models = new Map<string, Model>()
  const days = new Map<string, { inputTokens: number; outputTokens: number }>()
  const skills: Activity['skills'] = {}
  const usesSkill = (name: string | null, at: number) => {
    if (name) skills[name] = { count: (skills[name]?.count ?? 0) + 1, lastAt: isoTime(at) }
  }

  for (const { kind, at, text, model, cost, input, output, cacheRead, cacheWrite, forced } of messages) {
    if (kind === 'skill') usesSkill(text, at)
    if (kind === 'user' && text?.trim()) prompts.push({ content: text, timestamp: isoTime(at) })
    if (kind === 'compaction') compactions.push({ timestamp: isoTime(at), before: samples.at(-1)?.tokens ?? 0, forced: !!forced, summary: text ?? undefined })
    const read = (input ?? 0) + (cacheRead ?? 0) + (cacheWrite ?? 0)
    const total = read + (output ?? 0)
    if (!total) continue
    if (kind === 'assistant') samples.push({ timestamp: isoTime(at), tokens: total })
    const day = days.get(localDay(at)) ?? { inputTokens: 0, outputTokens: 0 }
    days.set(localDay(at), { inputTokens: day.inputTokens + read, outputTokens: day.outputTokens + (output ?? 0) })
    if (!model) continue
    const before = models.get(model)
    models.set(model, {
      model, ...(cost || before?.costUSD ? { costUSD: (before?.costUSD ?? 0) + (cost ?? 0) } : {}),
      inputTokens: (before?.inputTokens ?? 0) + (input ?? 0), outputTokens: (before?.outputTokens ?? 0) + (output ?? 0),
      cacheReadTokens: (before?.cacheReadTokens ?? 0) + (cacheRead ?? 0), cacheCreationTokens: (before?.cacheCreationTokens ?? 0) + (cacheWrite ?? 0),
    })
  }

  const files = new Set<string>()
  let filesAt: string | undefined
  for (const { name, status, at, path, skill, files: changed } of tools) {
    if (name === 'skill') usesSkill(skill, at)
    if (!name || !EDITS.includes(name) || status !== 'completed') continue
    const named: unknown[] = JSON.parse(changed ?? '[]')
    const own = named.filter((file) => typeof file === 'string')
    for (const file of own.length ? own : path ? [path] : []) files.add(withinFolder(file, session.directory))
    filesAt = isoTime(at)
  }

  const now = tools.filter(({ name, status }) => name && status && UNDER_WAY.includes(status)).map(({ name }) => name!)
  const last = now.at(-1)
  return {
    prompts, samples, compactions, skills, files: [...files], filesAt,
    models: [...new Set(messages.flatMap(({ kind, model }) => (kind === 'assistant' && model ? [model] : [])))],
    byModel: [...models.values()], daily: [...days].map(([date, tokens]) => ({ date, ...tokens })),
    toolsUsed: [...new Set(tools.flatMap(({ name }) => name ?? []))],
    tools: { count: tools.length, lastAt: tools.length ? isoTime(Math.max(...tools.map(({ at }) => at))) : undefined },
    busySince: session.busySince === null ? openTurn(messages) : session.busySince || undefined,
    question: now.some((name) => QUESTIONS.includes(name)),
    doing: last ? DOING[last] ?? 'tool' : 'thinking',
  }
}

/** Some tools name a file in full and others from the session's folder. */
const withinFolder = (file: string, folder: string) => (/^[\\/]/.test(file.slice(folder.length)) && file.startsWith(folder) ? file.slice(folder.length + 1) : file)

/** When the turn began that version 1 is still at, from its messages. */
function openTurn(messages: MessageRow[]): number | undefined {
  const last = messages.at(-1)
  if (!last || last.kind === 'skill' || (last.kind !== 'user' && last.done && last.finish !== 'tool-calls')) return undefined
  return messages.filter(({ kind }) => kind === 'user').at(-1)?.at
}
