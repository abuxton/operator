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
const date = z.iso.date().describe('The day where the person is, not in UTC.')
const dailyTokens = z.union([
  z.object({
    date,
    inputTokens: amount.describe('Every token the model read that day, the cached ones too. `inputTokens` in Usage leaves those out.'),
    outputTokens: amount.describe('Tokens the model wrote that day.'),
    totalTokens: none, estimated: none,
  }).meta({ id: 'DayOfTokens' }),
  z.object({
    date,
    totalTokens: amount.describe('A rough count, when nothing says which were read and which were written.'),
    estimated: z.literal(true).describe('Says that it is rough. The screens put ~ in front.'),
    inputTokens: none, outputTokens: none,
  }).meta({ id: 'RoughDayOfTokens' }),
], 'use inputTokens and outputTokens, or totalTokens with estimated: true')
const badges = z.array(z.string().min(1).max(12).refine((text) => text === text.toUpperCase(), 'use upper case'))

const tokens = {
  inputTokens: amount.describe('Tokens read for the first time, without the cached ones.'),
  outputTokens: amount.describe('Tokens written.'),
  cacheReadTokens: amount.describe('Tokens read from a cache.'),
  cacheCreationTokens: amount.describe('Tokens saved to a cache.'),
}

const where = z.enum(['terminal', 'desktop', 'editor', 'cloud', 'server'])

const sessionUsage = z.object({
  totalCostUSD: amount.optional().describe('What it cost, in US dollars, only if the agent says so.'),
  apiDurationMs: amount.optional().describe('How long the model took altogether, in milliseconds.'),
  linesAdded: count.optional().describe('Lines of code added.'),
  linesRemoved: count.optional().describe('Lines of code removed.'),
  ...tokens,
  byModel: z.array(z.object({
    model: z.string().describe('The model\'s name.'),
    costUSD: amount.optional().describe('What this model cost, in US dollars.'),
    ...tokens,
  })).describe('The same tokens, for each model.'),
}).meta({ id: 'Usage' })

const threadRecord = z.object({
  id: z.string().min(1).max(200).describe('Used once in the session. A subagent\'s is its `agentId` in the detail, so that its button can lead there.'),
  kind: z.enum(['tools', 'files', 'subagent', 'skill']).describe('What it is. Use one `tools` and one `files` for the whole session, and one entry for each subagent and skill.'),
  label: z.string().describe('What its button says.'),
  running: z.boolean().describe('Whether it is at work now.'),
  count: count.optional().describe('How many calls, files or uses.'),
  lastAt: time.optional().describe('When it last did something. Without it, and when it isn\'t running, it counts as long ago.'),
}).meta({ id: 'Thread' })

export const sessionRecord = z.object({
  nativeId: nativeId.describe('The agent\'s own id for the session. Letters, digits, `.`, `_` and `-`, at most 200, and not `.` or `..`. It stays the same for as long as the session exists, because the person\'s tags and notes hang on it.'),
  title: z.string().optional().describe('The title the agent gave it. Without one, the first line of `lastPrompt` shows.'),
  cwd: z.string().optional().describe('The full path of the folder it works in.'),
  repository: z.string().optional().describe('The repository it works in, such as `owner/name`.'),
  branch: z.string().optional().describe('The git branch.'),
  createdAt: time.describe('When it began.'),
  updatedAt: time.describe('When something last happened in it.'),
  status: z.enum(['running', 'idle', 'ended', 'unknown']).describe('`running` needs evidence, such as a live process. `idle` is open or recently used, and not at work. `unknown` is for when nothing tells.'),
  where: where.optional().describe('Where it runs. `editor` is inside one, such as VS Code, and `server` works with no window of its own. Without it, the rain shows a question mark.'),
  turn: z.enum(['working', 'waiting', 'ready']).optional().describe('Whose turn it is, for a session that is open. `waiting` can\'t go on without the person, because of a question or a permission, and sends the white rabbit through it. `ready` has finished its turn. Leave it out when the agent doesn\'t say.'),
  doing: z.enum(['reading', 'editing', 'running', 'thinking', 'helpers', 'tool']).optional().describe('What it is doing now. `running` is a command, `helpers` is waiting for its subagents, and `tool` is any other tool. It shows only while the session works.'),
  kind: z.enum(['coding', 'research', 'review', 'chat']).describe('What the work is. `chat` is for a model that isn\'t coding.'),
  lastPrompt: z.string().optional().describe('The last thing the person asked. Cut it at about 2,000 characters, because the whole list travels to the window. The detail has it in full.'),
  promptCount: count.describe('How many times the person asked something. 0 if it isn\'t recorded.'),
  toolsUsed: z.array(z.string()).describe('The name of each tool it used, once.'),
  agentTypes: z.array(z.string()).describe('The type of each subagent it used, once.'),
  models: z.array(z.string()).describe('The name of each model it used, once.'),
  agentVersion: z.string().optional().describe('The version of the agent.'),
  context: z.object({
    peak: amount.describe('The most tokens it held at once.'),
    initial: amount.optional().describe('The tokens it began with.'),
    window: z.number().positive().optional().describe('The most the model can hold.'),
    estimated: z.boolean().describe('Whether `window` is a guess. The screens then put ~ in front.'),
  }).optional().describe('How full the model\'s context got.'),
  contextMissing: z.enum(['pruned', 'not-recorded']).optional().describe('Why there is no `context`: the agent deleted it, or never recorded it.'),
  usage: sessionUsage.optional().describe('Totals for the whole session so far.'),
  daily: z.array(dailyTokens).optional().describe('The tokens of each day, for TOKENS and ACTIVITY.'),
  threads: z.array(threadRecord)
    .refine((threads) => new Set(threads.map(({ id }) => id)).size === threads.length, 'thread ids must be unique')
    .optional().describe('What goes on inside it. Each is a button under the rain when a person points at the session.'),
  badges: badges.optional().describe('Where it ran, such as `CLI`, `DESKTOP` or `VS CODE`, and anything else worth a tag: upper case, at most 12 characters each. The agent\'s name is shown already.'),
  continueCommand: z.string().regex(/^\P{Cc}+$/u, 'use one line').optional().describe('The line to type in a terminal to carry on with it. Only ever copied. Leave it out if any part of it can\'t be pasted safely.'),
}).meta({ id: 'SessionRecord' })

export const sessionAnnotation = z.object({
  title: z.string().optional().describe('Used only if the session has no title.'),
  badges: badges.optional().describe('Added to the session\'s own.'),
  where: where.optional().describe('Where it runs, if the session itself doesn\'t say.'),
}).meta({ id: 'SessionAnnotation' })

export const sessionDetail = z.object({
  userMessages: z.array(z.object({
    content: z.string().describe('What the person wrote, in full.'),
    model: z.string().optional().describe('The model it went to.'),
    timestamp: z.string().optional().describe('When, in ISO 8601.'),
  })).describe('Everything the person asked, oldest first.'),
  tokenHistory: z.array(z.object({
    timestamp: z.string().describe('When, in ISO 8601.'),
    tokens: amount.describe('The tokens in the context then.'),
    utilisation: amount.describe('The percentage of the context window in use.'),
  })).describe('How full the context was over time, oldest first. Empty if it isn\'t recorded.'),
  compactions: z.array(z.object({
    timestamp: z.string().describe('When, in ISO 8601.'),
    triggerUtilisation: amount.describe('The percentage in use when it happened.'),
    forced: z.boolean().describe('Whether the person asked for it.'),
    messagesReplaced: count.optional().describe('How many messages it replaced.'),
    newMessages: count.optional().describe('How many it put in their place.'),
    tokensSaved: z.number().optional().describe('How many tokens it freed.'),
    summary: z.string().optional().describe('The summary it wrote. No screen shows it yet.'),
    checkpointContent: z.string().optional().describe('The checkpoint it saved. No screen shows it yet.'),
  })).describe('Each time the conversation was shortened to make room.'),
  filesModified: z.array(z.string()).describe('Each file it changed: a full path, or one from `cwd`.'),
  contextCost: z.object({
    items: z.array(z.object({
      label: z.string().describe('What it is.'),
      path: z.string().optional().describe('Its file.'),
      tokens: amount.describe('What it takes.'),
    })).describe('Each thing that is loaded into every session.'),
    totalTokens: amount.describe('What they take together.'),
  }).optional().describe('What fills the context before the person has asked anything. No screen shows it yet.'),
  subagents: z.array(z.object({
    agentId: z.string().describe('Its id, used once in the session.'),
    type: z.string().describe('What kind of subagent it is.'),
    description: z.string().optional().describe('What it was asked to do.'),
    model: z.string().optional().describe('The model it used.'),
    peakTokens: amount.describe('The most tokens it held at once.'),
    outputTokens: amount.describe('The tokens it wrote.'),
    toolCalls: count.describe('How many times it used a tool.'),
    costUSD: amount.optional().describe('What it cost, in US dollars.'),
  })).optional().describe('The subagents it started.'),
}).meta({ id: 'SessionDetail' })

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
