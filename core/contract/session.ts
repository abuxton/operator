// SessionUsage and SessionDetail keep gridwatch's shape.
// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import { z } from 'zod'
import { firstProblem } from './manifest'

/** Safe as a file name, because the core keeps a person's notes in a file per session. */
export const nativeId = z.string().regex(/^[A-Za-z0-9._-]{1,200}$/).refine((id) => id !== '.' && id !== '..')
const time = z.iso.datetime({ offset: true })
const count = z.number().int().nonnegative()
const amount = z.number().nonnegative()
const none = z.never().optional()
/** The tokens of one local day. Some agents record no more than a rough total. */
const dailyTokens = z.union([
  z.object({ date: z.iso.date(), inputTokens: amount, outputTokens: amount, totalTokens: none, estimated: none }),
  z.object({ date: z.iso.date(), totalTokens: amount, estimated: z.literal(true), inputTokens: none, outputTokens: none }),
], 'use inputTokens and outputTokens, or totalTokens with estimated: true')
const badges = z.array(z.string().min(1).max(12).refine((text) => text === text.toUpperCase(), 'use upper case'))

const tokens = {
  inputTokens: amount,
  outputTokens: amount,
  cacheReadTokens: amount,
  cacheCreationTokens: amount,
}

/** Where it runs. `editor` is inside one, such as VS Code, and `server` works with no window of its own. */
const where = z.enum(['terminal', 'desktop', 'editor', 'cloud', 'server'])

/** Totals for the whole session so far. */
const sessionUsage = z.object({
  totalCostUSD: amount.optional(),
  apiDurationMs: amount.optional(),
  linesAdded: count.optional(),
  linesRemoved: count.optional(),
  ...tokens,
  byModel: z.array(z.object({ model: z.string(), costUSD: amount.optional(), ...tokens })),
})

/** One thing going on inside a session. A subagent's id is its `agentId` in the detail. */
const threadRecord = z.object({
  id: z.string().min(1).max(200),
  kind: z.enum(['tools', 'files', 'subagent', 'skill']),
  label: z.string(),
  running: z.boolean(),
  count: count.optional(),
  lastAt: time.optional(),
})

export const sessionRecord = z.object({
  nativeId,
  title: z.string().optional(),
  cwd: z.string().optional(),
  repository: z.string().optional(),
  branch: z.string().optional(),
  createdAt: time,
  updatedAt: time,
  status: z.enum(['running', 'idle', 'ended', 'unknown']),
  where: where.optional(),
  /**
   * For a session that is open: whose turn it is. `waiting` is only for one that can't go on without the person, because of a
   * question or a permission. `ready` has finished its turn. Leave it out when the agent doesn't say.
   */
  turn: z.enum(['working', 'waiting', 'ready']).optional(),
  /** What it is doing now, if that is known. `helpers` is waiting for its subagents, and `tool` using any other tool. */
  doing: z.enum(['reading', 'editing', 'running', 'thinking', 'helpers', 'tool']).optional(),
  /** `chat` is for work with a model that isn't coding. */
  kind: z.enum(['coding', 'research', 'review', 'chat']),
  lastPrompt: z.string().optional(),
  promptCount: count,
  toolsUsed: z.array(z.string()),
  agentTypes: z.array(z.string()),
  models: z.array(z.string()),
  agentVersion: z.string().optional(),
  context: z.object({
    peak: amount,
    initial: amount.optional(),
    window: z.number().positive().optional(),
    estimated: z.boolean(),
  }).optional(),
  contextMissing: z.enum(['pruned', 'not-recorded']).optional(),
  usage: sessionUsage.optional(),
  daily: z.array(dailyTokens).optional(),
  threads: z.array(threadRecord)
    .refine((threads) => new Set(threads.map(({ id }) => id)).size === threads.length, 'thread ids must be unique')
    .optional(),
  /** Where it ran, such as CLI or DESKTOP, and anything else worth a tag. The agent's name is shown already. */
  badges: badges.optional(),
  /** What to type in a terminal to carry on with it. Shown whole and only ever copied. */
  continueCommand: z.string().regex(/^\P{Cc}+$/u, 'use one line').optional(),
})

export const sessionAnnotation = z.object({ title: z.string().optional(), badges: badges.optional(), where: where.optional() })

export const sessionDetail = z.object({
  userMessages: z.array(z.object({ content: z.string(), model: z.string().optional(), timestamp: z.string().optional() })),
  /** `utilisation` is the percentage of the context window in use. */
  tokenHistory: z.array(z.object({ timestamp: z.string(), tokens: amount, utilisation: amount })),
  compactions: z.array(z.object({
    timestamp: z.string(),
    triggerUtilisation: amount,
    forced: z.boolean(),
    messagesReplaced: count.optional(),
    newMessages: count.optional(),
    tokensSaved: z.number().optional(),
    summary: z.string().optional(),
    checkpointContent: z.string().optional(),
  })),
  filesModified: z.array(z.string()),
  contextCost: z.object({
    items: z.array(z.object({ label: z.string(), path: z.string().optional(), tokens: amount })),
    totalTokens: amount,
  }).optional(),
  subagents: z.array(z.object({
    agentId: z.string(),
    type: z.string(),
    description: z.string().optional(),
    model: z.string().optional(),
    peakTokens: amount,
    outputTokens: amount,
    toolCalls: count,
    costUSD: amount.optional(),
  })).optional(),
})

export type SessionRecord = z.infer<typeof sessionRecord>
export type SessionUsage = z.infer<typeof sessionUsage>
export type ThreadRecord = z.infer<typeof threadRecord>
export type SessionAnnotation = z.infer<typeof sessionAnnotation>
export type SessionDetail = z.infer<typeof sessionDetail>

/** Keeps the valid records. Of two with one id, the later is kept. `problems` says what was wrong with the others. */
export function parseRecords(raw: unknown): { records: SessionRecord[]; rejected: number; problems: string[] } {
  const records = new Map<string, SessionRecord>()
  const problems: string[] = []
  for (const item of Array.isArray(raw) ? raw : [raw]) {
    const result = sessionRecord.safeParse(item)
    if (!result.success) {
      const id: unknown = item?.nativeId
      problems.push(`${typeof id === 'string' ? id.slice(0, 200) : 'a session'}: ${firstProblem(result.error)}`)
      continue
    }
    if (records.has(result.data.nativeId)) problems.push(`${result.data.nativeId}: reported twice`)
    records.set(result.data.nativeId, result.data)
  }
  return { records: [...records.values()], rejected: problems.length, problems }
}
