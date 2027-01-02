// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
// ── Claude Code session parsing ───────────────────────────────────────────────
//
// Claude Code writes one JSONL transcript per session to
//   ${CLAUDE_CONFIG_DIR:-~/.claude}/projects/<encoded-cwd>/<sessionId>.jsonl
// (subagent transcripts live under <sessionId>/subagents/ and are not sessions).
//
// The transcript format is internal to Claude Code and changes between releases, so
// everything here is parsed defensively: unknown line types are ignored and every field
// is type-checked before use. Transcripts are never written to — Claude sessions are
// read-only here.
//
// This module has no Electron imports so it can be exercised outside the app.

import path from 'node:path'
import fs from 'node:fs'
import type { SessionDetail, SessionRecord, SessionUsage } from '../../../core/contract'
import { GrowingFiles, type LineReader } from '../../../core/growing-files'
import { isoTime, mapWithConcurrency, type ForEachLine } from '../../../core/session-files'
import { localDay } from '../../../core/stats'
import { fileFingerprint, type Fingerprint } from './files'

type TokenDataPoint = SessionDetail['tokenHistory'][number]
type CompactionEvent = SessionDetail['compactions'][number]
type SubagentUsage = NonNullable<SessionDetail['subagents']>[number]
type ModelUsage = SessionUsage['byModel'][number]

interface Uses { count: number; lastAt?: string }

type Doing = NonNullable<SessionRecord['doing']>

export interface ParsedClaudeSession {
  id: string
  cwd: string
  branch?: string
  title?: string
  claudeVersion?: string
  /** The apps it was used from, by Claude Code's own names for them, in first-use order. */
  entrypoints: string[]
  lastEntrypoint?: string
  /** The latest tool that hasn't answered yet, by what it does. */
  pending?: Doing
  createdAt?: string
  updatedAt?: string
  lastPrompt?: string
  userMessages: { content: string; model?: string; timestamp?: string }[]
  toolsUsed: string[]
  agentTypes: string[]
  filesModified: string[]
  tokenHistory: TokenDataPoint[]
  compactions: CompactionEvent[]
  peakTokens: number
  initialTokens?: number
  contextWindow?: number
  contextWindowEstimated: boolean
  model?: string
  /** Every model that answered in the main thread, in first-use order. */
  models: string[]
  /** Without its subagents. */
  cost: SessionUsage
  counts: TokenCounts
  /** The subagents that older versions of Claude Code wrote into the transcript itself. */
  sidechain: TokenCounts
  costState: unknown
  /** Number of tool_use blocks issued. */
  toolCalls: number
  /** Tokens per local day, without its subagents. Input includes what was read from and written to the cache. */
  daily: NonNullable<SessionRecord['daily']>
  /** What the session did, and when it last did it. `files` counts files, not edits. */
  activity: { tools: Uses; files: Uses; skills: (Uses & { name: string })[] }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** List every top-level session transcript under the projects directory. */
export async function listClaudeTranscripts(projectsDir: string): Promise<{ id: string; file: string }[]> {
  let projects: fs.Dirent[]
  try {
    projects = await fs.promises.readdir(projectsDir, { withFileTypes: true })
  } catch {
    return []
  }
  const out: { id: string; file: string }[] = []
  for (const p of projects) {
    if (!p.isDirectory()) continue
    const dir = path.join(projectsDir, p.name)
    let files: fs.Dirent[]
    try {
      files = await fs.promises.readdir(dir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const f of files) {
      if (!f.isFile() || !f.name.endsWith('.jsonl')) continue
      const id = f.name.slice(0, -'.jsonl'.length)
      if (UUID_RE.test(id)) out.push({ id, file: path.join(dir, f.name) })
    }
  }
  return out
}

// Context windows by model family (Claude model table, checked 2026-12-31 at
// https://platform.claude.com/docs/en/about-claude/models/overview). Transcripts never
// record the window itself, so it is inferred from the model id. Order matters: the first
// matching rule wins.
const WINDOW_1M = 1_000_000
const WINDOW_200K = 200_000
const CONTEXT_WINDOW_RULES: [RegExp, number][] = [
  [/^claude-(fable|mythos)-/, WINDOW_1M],
  [/^claude-opus-(5|4-[678])\b/, WINDOW_1M],
  [/^claude-sonnet-(5|4-6)\b/, WINDOW_1M],
  [/^claude-haiku-5\b/, WINDOW_1M],
  [/^claude-(opus|sonnet|haiku)-4\b/, WINDOW_200K],
  [/^claude-3/, WINDOW_200K],
]

/** Context window for a known Claude model id, or undefined if the id isn't recognised. */
export function claudeContextWindow(model: string): number | undefined {
  // Tolerate provider prefixes (e.g. Bedrock "us.anthropic.") and "@version" suffixes.
  const id = model.toLowerCase().replace(/^(?:[a-z]+\.)?anthropic\./, '').split('@')[0]
  return CONTEXT_WINDOW_RULES.find(([re]) => re.test(id))?.[1]
}

/**
 * Window for a session that used these models. Uses the largest known window; falls back to
 * 200K (or 1M if the peak didn't fit) and marks the result as estimated when no model is
 * recognised or the observed peak exceeds the table value.
 */
export function windowForModels(models: string[], peak: number): { window: number; estimated: boolean } {
  const known = models.map(claudeContextWindow).filter((w): w is number => w !== undefined)
  const best = known.length ? Math.max(...known) : undefined
  if (best !== undefined && peak <= best) return { window: best, estimated: false }
  return { window: peak > WINDOW_200K ? WINDOW_1M : WINDOW_200K, estimated: true }
}

// Keep IPC payloads small: long sessions can have thousands of API requests.
const MAX_HISTORY_POINTS = 400

// Harness-injected "user" text that is not a genuine prompt.
const NON_PROMPT_PREFIXES = [
  '<local-command-stdout>',
  '<local-command-stderr>',
  '<local-command-caveat>',
  '<system-reminder>',
  '<task-notification>',
  '<bash-stdout>',
  '<bash-stderr>',
  '[Request interrupted',
]

/** Turn a raw user message into display text, or null if it is not a genuine prompt. */
export function normaliseUserText(raw: string): string | null {
  const text = raw.trim()
  if (!text) return null
  if (NON_PROMPT_PREFIXES.some((p) => text.startsWith(p))) return null
  // Slash commands are stored as <command-name>/x</command-name>…<command-args>y</command-args>
  const cmd = text.match(/<command-name>([^<]*)<\/command-name>/)
  if (cmd) {
    const args = text.match(/<command-args>([\s\S]*?)<\/command-args>/)?.[1]?.trim()
    return args ? `${cmd[1].trim()} ${args}` : cmd[1].trim()
  }
  return text
}

function userText(content: unknown): string | null {
  if (typeof content === 'string') return normaliseUserText(content)
  if (!Array.isArray(content)) return null
  // Tool results come back as user messages; they are not prompts.
  if (content.some((b) => b && typeof b === 'object' && (b as { type?: unknown }).type === 'tool_result')) return null
  const parts = content
    .filter((b) => b && typeof b === 'object' && (b as { type?: unknown }).type === 'text')
    .map((b) => String((b as { text?: unknown }).text ?? ''))
  return parts.length ? normaliseUserText(parts.join('\n')) : null
}

function summarise(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim()
  return t.length > 240 ? `${t.slice(0, 237)}…` : t
}

function downsample(points: TokenDataPoint[]): TokenDataPoint[] {
  if (points.length <= MAX_HISTORY_POINTS) return points
  // Keep the highest point in each bucket so peaks survive.
  const size = points.length / MAX_HISTORY_POINTS
  const out: TokenDataPoint[] = []
  for (let i = 0; i < MAX_HISTORY_POINTS; i++) {
    const bucket = points.slice(Math.floor(i * size), Math.floor((i + 1) * size))
    if (bucket.length) out.push(bucket.reduce((m, p) => (p.tokens > m.tokens ? p : m)))
  }
  return out
}

const FILE_EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])
const AGENT_TOOLS = new Set(['Agent', 'Task'])
const READING_TOOLS = new Set(['Read', 'Grep', 'Glob', 'LS', 'NotebookRead', 'WebFetch', 'WebSearch'])
const COMMAND_TOOLS = new Set(['Bash', 'PowerShell'])
const doingWith = (tool: string): Doing =>
  (FILE_EDIT_TOOLS.has(tool) ? 'editing' : READING_TOOLS.has(tool) ? 'reading' : COMMAND_TOOLS.has(tool) ? 'running' : AGENT_TOOLS.has(tool) ? 'helpers' : 'tool')

// Only these top-level line types are parsed; everything else is skipped before JSON.parse
// (api-request-blob and similar lines can be very large).
const INTERESTING = ['"type":"cost-state"', '"type":"user"', '"type":"assistant"', '"type":"system"', '"type":"ai-title"', '"type":"custom-title"', '"type":"last-prompt"', '"type":"summary"']

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined)

// The text of a skill reaches the model as a "user" line that starts like this, whoever asked for the skill.
const SKILL_TEXT = 'Base directory for this skill:'
const isSkillText = (content: unknown): boolean =>
  (typeof content === 'string' ? content : Array.isArray(content) ? content[0]?.text : undefined)?.startsWith?.(SKILL_TEXT) ?? false

/** Tokens as the requests in a transcript add up, by model and by local day. */
export interface TokenCounts { byModel: Map<string, ModelUsage>; byDay: Map<string, { inputTokens: number; outputTokens: number }> }
const noCounts = (): TokenCounts => ({ byModel: new Map(), byDay: new Map() })

const KINDS = ['inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheCreationTokens'] as const
const noTokens = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheCreationTokens: 0 }

/** Claude Code adds `[1m]` to a model used with a long context in its totals, and not in its transcripts. */
const modelName = (model: string) => model.replace(/\[[^\]]*\]$/, '')

/**
 * What a session used: what its transcripts add up to, or Claude Code's own total from its last cost-state entry
 * where that is more. That total has tokens that no transcript shows, mostly input read from the cache; why isn't known. It can
 * also be less, because it may begin again when a session is resumed. Cost, durations and lines are only in cost-state.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function usageOf(costState: any, counts: TokenCounts[]): SessionUsage {
  const counted = new Map<string, ModelUsage>()
  const stated = new Map<string, ModelUsage>()
  const add = (to: Map<string, ModelUsage>, { model: name, costUSD, ...tokens }: ModelUsage) => {
    const model = modelName(name)
    const sum = to.get(model) ?? { model, ...noTokens }
    for (const kind of KINDS) sum[kind] += tokens[kind]
    if (costUSD !== undefined) sum.costUSD = (sum.costUSD ?? 0) + costUSD
    to.set(model, sum)
  }
  for (const { byModel } of counts) for (const usage of byModel.values()) add(counted, usage)
  const own = costState?.modelUsage
  if (own && typeof own === 'object') {
    for (const [model, u] of Object.entries(own as Record<string, Record<string, unknown>>)) {
      add(stated, {
        model,
        costUSD: num(u?.costUSD),
        inputTokens: num(u?.inputTokens) ?? 0,
        outputTokens: num(u?.outputTokens) ?? 0,
        cacheReadTokens: num(u?.cacheReadInputTokens) ?? 0,
        cacheCreationTokens: num(u?.cacheCreationInputTokens) ?? 0,
      })
    }
  }
  const byModel = [...new Set([...stated.keys(), ...counted.keys()])].map((model): ModelUsage => {
    const [theirs, ours] = [stated.get(model), counted.get(model)]
    const most = { ...(theirs ?? ours)! }
    for (const kind of KINDS) most[kind] = Math.max(theirs?.[kind] ?? 0, ours?.[kind] ?? 0)
    return most
  })
  byModel.sort((a, b) => (b.costUSD ?? 0) - (a.costUSD ?? 0) || b.outputTokens - a.outputTokens)
  const sum = (kind: (typeof KINDS)[number]) => byModel.reduce((total, usage) => total + usage[kind], 0)
  return {
    totalCostUSD: num(costState?.totalCostUSD),
    apiDurationMs: num(costState?.totalAPIDuration),
    linesAdded: num(costState?.totalLinesAdded),
    linesRemoved: num(costState?.totalLinesRemoved),
    inputTokens: sum('inputTokens'),
    outputTokens: sum('outputTokens'),
    cacheReadTokens: sum('cacheReadTokens'),
    cacheCreationTokens: sum('cacheCreationTokens'),
    byModel,
  }
}

/** Tokens per local day, earliest first. */
export function dailyOf(counts: TokenCounts[]): NonNullable<SessionRecord['daily']> {
  const days: TokenCounts['byDay'] = new Map()
  for (const [date, { inputTokens, outputTokens }] of counts.flatMap(({ byDay }) => [...byDay])) {
    const day = days.get(date) ?? { inputTokens: 0, outputTokens: 0 }
    days.set(date, { inputTokens: day.inputTokens + inputTokens, outputTokens: day.outputTokens + outputTokens })
  }
  return [...days].map(([date, tokens]) => ({ date, ...tokens })).sort((a, b) => a.date.localeCompare(b.date))
}

/**
 * Parse one transcript in a single streaming pass. Returns null if the read failed part-way
 * (so callers don't cache a truncated result), or a session with no messages if the file
 * holds nothing displayable.
 */
export async function parseClaudeTranscript(
  file: string,
  id: string,
  forEachLine: ForEachLine,
  opts: TranscriptOptions = {},
): Promise<ParsedClaudeSession | null> {
  const reader = transcriptReader(id, opts)
  return await forEachLine(file, reader.line) ? reader.result() : null
}

interface TranscriptOptions { includeSidechain?: boolean }

/** Takes in a transcript line by line. */
export function transcriptReader(id: string, opts: TranscriptOptions = {}): LineReader<ParsedClaudeSession> {
  // Subagent transcripts mark every line as sidechain; the main transcript's sidechain lines
  // belong to subagents and are excluded.
  const skipSidechain = !opts.includeSidechain
  const s: ParsedClaudeSession = {
    id,
    cwd: '',
    entrypoints: [],
    userMessages: [],
    toolsUsed: [],
    agentTypes: [],
    filesModified: [],
    tokenHistory: [],
    compactions: [],
    peakTokens: 0,
    contextWindowEstimated: false,
    models: [],
    cost: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheCreationTokens: 0, byModel: [] },
    counts: noCounts(),
    sidechain: noCounts(),
    costState: undefined,
    toolCalls: 0,
    daily: [],
    activity: { tools: { count: 0 }, files: { count: 0 }, skills: [] },
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let lastCostState: any
  const models = new Set<string>()
  const tools = new Set<string>()
  const agents = new Set<string>()
  const files = new Set<string>()
  /** The output counted so far for each message. */
  const counted = new Map<string, number>()
  const skills = new Map<string, Uses>()
  // A command the person typed. It was a skill if the next line is a skill's text.
  let typedCommand: string | undefined
  const useSkill = (name: string, lastAt = s.updatedAt) => {
    const key = name.slice(0, 150)
    skills.set(key, { count: (skills.get(key)?.count ?? 0) + 1, lastAt })
  }
  /** Tools that haven't answered yet, by the id of their call. */
  const pending = new Map<unknown, Doing>()
  let aiTitle: string | undefined
  let customTitle: string | undefined
  let legacySummary: string | undefined
  let awaitingModel: ParsedClaudeSession['userMessages'] = []
  let awaitingCompactSummary: CompactionEvent | null = null
  const rawHistory: TokenDataPoint[] = []

  /**
   * Adds the usage of a message, and gives its input tokens if they weren't counted before. One API response is split
   * across several lines sharing a message id and usage. The first lines can hold an unfinished output count, so a
   * later, larger one adds the difference.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function count(to: TokenCounts, { id: mid, usage: u }: any, model: string, ts?: string): number {
    if (!u || typeof u !== 'object') return 0
    const before = typeof mid === 'string' ? counted.get(mid) : undefined
    const n = (k: string): number => num(u[k]) ?? 0
    const first = before === undefined
    const output = Math.max(0, n('output_tokens') - (before ?? 0))
    if (typeof mid === 'string') counted.set(mid, (before ?? 0) + output)
    if (!first && !output) return 0
    const [input, cacheRead, cacheCreation] = first
      ? [n('input_tokens'), n('cache_read_input_tokens'), n('cache_creation_input_tokens')] : [0, 0, 0]
    const tokens = input + cacheRead + cacheCreation
    const mu = to.byModel.get(model) ?? { model, ...noTokens }
    to.byModel.set(model, mu)
    mu.inputTokens += input
    mu.outputTokens += output
    mu.cacheReadTokens += cacheRead
    mu.cacheCreationTokens += cacheCreation
    if (ts) {
      const date = localDay(ts)
      const day = to.byDay.get(date) ?? { inputTokens: 0, outputTokens: 0 }
      to.byDay.set(date, { inputTokens: day.inputTokens + tokens, outputTokens: day.outputTokens + output })
    }
    return tokens
  }

  const line = (text: string): void => {
    if (!text || !INTERESTING.some((m) => text.includes(m))) return
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let e: any
    try {
      e = JSON.parse(text)
    } catch {
      return
    }
    if (!e || typeof e !== 'object') return
    const ts = isoTime(e.timestamp)
    if (ts) {
      if (!s.createdAt || ts < s.createdAt) s.createdAt = ts
      if (!s.updatedAt || ts > s.updatedAt) s.updatedAt = ts
    }
    if (typeof e.cwd === 'string' && e.cwd && !s.cwd) s.cwd = e.cwd
    if (typeof e.gitBranch === 'string' && e.gitBranch) s.branch = e.gitBranch
    if (typeof e.version === 'string' && e.version) s.claudeVersion = e.version
    if (typeof e.entrypoint === 'string') s.lastEntrypoint = e.entrypoint
    if (typeof e.entrypoint === 'string' && !s.entrypoints.includes(e.entrypoint)) s.entrypoints.push(e.entrypoint)

    switch (e.type) {
      case 'ai-title':
        if (typeof e.aiTitle === 'string' && e.aiTitle.trim()) aiTitle = e.aiTitle.trim()
        return
      case 'custom-title':
        if (typeof e.customTitle === 'string' && e.customTitle.trim()) customTitle = e.customTitle.trim()
        return
      case 'summary':
        if (typeof e.summary === 'string' && e.summary.trim()) legacySummary = e.summary.trim()
        return
      case 'cost-state':
        lastCostState = e // written after each turn; the last one is the session total
        return
      case 'last-prompt':
        if (typeof e.lastPrompt === 'string') {
          const t = normaliseUserText(e.lastPrompt)
          if (t) s.lastPrompt = t
        }
        return
      case 'system':
        if (e.subtype === 'compact_boundary' && e.compactMetadata && typeof e.compactMetadata === 'object') {
          const pre = num(e.compactMetadata.preTokens) ?? 0
          const c: CompactionEvent = {
            timestamp: ts || '',
            triggerUtilisation: pre, // converted to % once the window is known
            forced: e.compactMetadata.trigger === 'manual',
          }
          s.compactions.push(c)
          awaitingCompactSummary = c
          if (pre > 0) rawHistory.push({ timestamp: ts || '', tokens: pre, utilisation: 0 })
        }
        return
      case 'user': {
        if (e.isSidechain && skipSidechain) return
        const content = e.message?.content
        if (e.isCompactSummary) {
          if (awaitingCompactSummary && typeof content === 'string') {
            awaitingCompactSummary.summary = summarise(content)
            awaitingCompactSummary.checkpointContent = content
          }
          awaitingCompactSummary = null
          return
        }
        if (e.isMeta) {
          if (typedCommand && isSkillText(content)) useSkill(typedCommand, ts)
          typedCommand = undefined
          return
        }
        if (Array.isArray(content)) for (const b of content) if (b?.type === 'tool_result') pending.delete(b.tool_use_id)
        const prompt = userText(content)
        if (!prompt) return
        pending.clear()
        typedCommand = /^\/(\S+)/.exec(prompt)?.[1]
        const um = { content: prompt, timestamp: ts }
        s.userMessages.push(um)
        awaitingModel.push(um)
        return
      }
      case 'assistant': {
        const m = e.message
        if (!m || typeof m !== 'object') return
        const model = typeof m.model === 'string' && m.model !== '<synthetic>' ? m.model : undefined
        if (e.isSidechain && skipSidechain) {
          if (model) count(s.sidechain, m, model, ts)
          return
        }
        typedCommand = undefined
        if (model) {
          s.model = model
          models.add(model)
          for (const um of awaitingModel) um.model = model
          awaitingModel = []
        }
        if (Array.isArray(m.content)) {
          for (const b of m.content) {
            if (!b || b.type !== 'tool_use' || typeof b.name !== 'string') continue
            tools.add(b.name)
            pending.set(b.id, doingWith(b.name))
            s.toolCalls++
            s.activity.tools.lastAt = ts ?? s.activity.tools.lastAt
            const input = b.input && typeof b.input === 'object' ? b.input : {}
            if (AGENT_TOOLS.has(b.name)) agents.add(typeof input.subagent_type === 'string' ? input.subagent_type : 'general-purpose')
            if (FILE_EDIT_TOOLS.has(b.name)) {
              const fp = input.file_path ?? input.notebook_path
              if (typeof fp === 'string' && fp) {
                files.add(fp)
                s.activity.files.lastAt = ts ?? s.activity.files.lastAt
              }
            }
            if (b.name === 'Skill' && typeof input.skill === 'string' && input.skill) useSkill(input.skill, ts)
          }
        }
        if (model) {
          const tokens = count(s.counts, m, model, ts)
          if (tokens > 0) rawHistory.push({ timestamp: ts || '', tokens, utilisation: 0 })
        }
        return
      }
    }
  }

  /** Copies what goes on changing, so that an earlier answer stays as it was. */
  function result(): ParsedClaudeSession {
    const history = rawHistory.map((point) => ({ ...point })).sort((a, b) => a.timestamp.localeCompare(b.timestamp))
    const peakTokens = history.reduce((mx, p) => Math.max(mx, p.tokens), 0)
    const { window, estimated } = peakTokens ? windowForModels([...models], peakTokens) : { window: undefined, estimated: false }
    const share = (tokens: number) => (window ? (tokens / window) * 100 : 0)
    for (const point of history) point.utilisation = share(point.tokens)
    return {
      ...s,
      entrypoints: [...s.entrypoints],
      userMessages: [...s.userMessages],
      counts: structuredClone(s.counts),
      sidechain: structuredClone(s.sidechain),
      pending: [...pending.values()].at(-1),
      title: customTitle || aiTitle || legacySummary,
      toolsUsed: [...tools],
      agentTypes: [...agents],
      models: [...models],
      costState: lastCostState,
      cost: usageOf(lastCostState, [s.counts]),
      filesModified: [...files],
      activity: {
        tools: { ...s.activity.tools, count: s.toolCalls },
        files: { ...s.activity.files, count: files.size },
        skills: [...skills].map(([name, uses]) => ({ name, ...uses })),
      },
      daily: dailyOf([s.counts]),
      peakTokens,
      initialTokens: history[0]?.tokens,
      contextWindow: window,
      contextWindowEstimated: estimated,
      compactions: s.compactions.map((each) => ({ ...each, triggerUtilisation: share(each.triggerUtilisation) })),
      tokenHistory: downsample(history),
    }
  }
  return { line, result }
}

/** What subagent transcripts held when they were last read, by file. */
export type SubagentCache = Map<string, Fingerprint & SubagentRead>
export interface SubagentRead { usage: SubagentUsage; counts: TokenCounts }

/**
 * Parse the subagent transcripts of a session: `<transcript without .jsonl>/subagents/agent-*.jsonl`,
 * each optionally described by a sibling `agent-*.meta.json`. Largest output first. With a cache, only
 * those that changed are read, and with `growing`, only what is new in them.
 */
export async function parseClaudeSubagents(
  transcriptFile: string,
  forEachLine: ForEachLine,
  cache?: SubagentCache,
  growing?: GrowingFiles,
): Promise<SubagentUsage[]> {
  return (await readClaudeSubagents(transcriptFile, forEachLine, cache, growing)).map(({ usage }) => usage)
}

/** The same, with the tokens of each by day and by model. */
export async function readClaudeSubagents(
  transcriptFile: string,
  forEachLine: ForEachLine,
  cache: SubagentCache = new Map(),
  growing?: GrowingFiles,
): Promise<SubagentRead[]> {
  const dir = path.join(transcriptFile.replace(/\.jsonl$/, ''), 'subagents')
  let names: string[]
  try {
    names = (await fs.promises.readdir(dir)).filter((f) => /^agent-.+\.jsonl$/.test(f))
  } catch {
    return []
  }
  const found = await mapWithConcurrency(names, 8, async (name) => {
    const file = path.join(dir, name)
    const now = await fileFingerprint(file)
    if (!now) return null
    const known = cache.get(file)
    if (known && known.size === now.size && known.mtimeMs === now.mtimeMs) return known
    const read = await parseSubagent(dir, name, forEachLine, growing)
    if (read) cache.set(file, { ...now, ...read })
    return read ?? known ?? null
  })
  return found.filter((read) => read !== null).sort((a, b) => b.usage.outputTokens - a.usage.outputTokens)
}

async function parseSubagent(dir: string, name: string, forEachLine: ForEachLine, growing = new GrowingFiles(forEachLine)): Promise<SubagentRead | null> {
  const agentId = name.slice('agent-'.length, -'.jsonl'.length)
  const parsed = await growing.read(path.join(dir, name), () => transcriptReader(agentId, { includeSidechain: true }))
  if (!parsed) return null
  let meta: Record<string, unknown> = {}
  try {
    const raw = JSON.parse(await fs.promises.readFile(path.join(dir, `agent-${agentId}.meta.json`), 'utf-8'))
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) meta = raw
  } catch { /* missing or corrupt meta */ }
  return {
    counts: parsed.counts,
    usage: {
      agentId,
      type: typeof meta.agentType === 'string' && meta.agentType ? meta.agentType : 'unknown',
      description: typeof meta.description === 'string' ? meta.description : undefined,
      model: parsed.model,
      peakTokens: parsed.peakTokens,
      outputTokens: parsed.cost.outputTokens,
      toolCalls: parsed.toolCalls,
      costUSD: parsed.cost.totalCostUSD,
    },
  }
}
