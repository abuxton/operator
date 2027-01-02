// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { fileURLToPath } from 'node:url'
import { forEachLine as readLines, type ForEachLine } from '../../../core/session-files'
import { claudeContextWindow, listClaudeTranscripts, normaliseUserText, parseClaudeSubagents, parseClaudeTranscript, transcriptReader, windowForModels, type ParsedClaudeSession } from './transcripts'

const fixture = (name: string) => fileURLToPath(new URL(`../__fixtures__/${name}`, import.meta.url))

const ID = '00000000-0000-4000-8000-000000000001'

async function parse(name: string): Promise<ParsedClaudeSession> {
  const s = await parseClaudeTranscript(fixture(name), ID, readLines)
  expect(s).not.toBeNull()
  return s!
}

describe('parseClaudeTranscript', () => {
  it('extracts prompts, skipping meta and tool results, normalising slash commands', async () => {
    const s = await parse('basic.jsonl')
    expect(s.userMessages.map((m) => m.content)).toEqual(['hello', '/review 42'])
    expect(s.userMessages[0].model).toBe('claude-opus-5-5')
    expect(s.cwd).toBe('/home/dev/project')
    expect(s.branch).toBe('main')
  })

  it('prefers custom-title over ai-title', async () => {
    expect((await parse('basic.jsonl')).title).toBe('Renamed')
  })

  it('counts usage once per message id', async () => {
    const s = await parse('basic.jsonl')
    expect(s.tokenHistory.map((p) => p.tokens)).toEqual([1100, 2000])
    expect(s.peakTokens).toBe(2000)
    expect(s.initialTokens).toBe(1100)
  })

  it('uses the model table for the context window', async () => {
    const s = await parse('basic.jsonl')
    expect(s.models).toEqual(['claude-opus-5-5'])
    expect(s.contextWindow).toBe(1000000)
    expect(s.contextWindowEstimated).toBe(false)
  })

  it('collects tools, agents and edited files', async () => {
    const s = await parse('basic.jsonl')
    expect([...s.toolsUsed].sort()).toEqual(['Agent', 'Edit'])
    expect(s.agentTypes).toEqual(['Explore'])
    expect(s.filesModified).toEqual(['/home/dev/project/a.ts'])
  })

  it('records compactions with summary, manual trigger and 1M window above 200K', async () => {
    const s = await parse('compaction.jsonl')
    expect(s.contextWindow).toBe(1000000)
    expect(s.compactions).toHaveLength(1)
    expect(s.compactions[0]).toMatchObject({ forced: true, summary: 'Summary text', checkpointContent: 'Summary text' })
    expect(s.compactions[0].triggerUtilisation).toBeCloseTo(25)
  })

  it('reads cost and totals from the last cost-state', async () => {
    const { cost } = await parse('cost.jsonl')
    expect(cost.totalCostUSD).toBe(0.5)
    expect(cost.apiDurationMs).toBe(1200)
    expect(cost.linesAdded).toBe(8)
    expect(cost.linesRemoved).toBe(2)
    // With the background calls of the small model, which the transcript doesn't have.
    expect(cost.outputTokens).toBe(151)
    expect(cost.inputTokens).toBe(37)
    expect(cost.cacheReadTokens).toBe(3000)
    expect(cost.cacheCreationTokens).toBe(5)
    expect(cost.byModel.map((m) => m.model)).toEqual(['claude-opus-5-5', 'claude-haiku-5-5'])
    expect(cost.byModel[0]).toMatchObject({ costUSD: 0.49, outputTokens: 150, cacheReadTokens: 3000 })
  })

  it('falls back to per-request usage when there is no cost-state', async () => {
    const { cost } = await parse('basic.jsonl')
    expect(cost.totalCostUSD).toBeUndefined()
    expect(cost.outputTokens).toBe(0)
    expect(cost.cacheReadTokens).toBe(1000)
    expect(cost.byModel).toEqual([{ model: 'claude-opus-5-5', inputTokens: 2010, outputTokens: 0, cacheReadTokens: 1000, cacheCreationTokens: 90 }])
  })

  it('handles metadata-only transcripts', async () => {
    const s = await parse('metadata-only.jsonl')
    expect(s.userMessages).toHaveLength(0)
    expect(s.peakTokens).toBe(0)
  })

  it('skips a truncated trailing line', async () => {
    expect((await parse('malformed.jsonl')).userMessages.map((m) => m.content)).toEqual(['ok'])
  })

  it('ignores sidechain lines', async () => {
    const s = await parse('sidechain.jsonl')
    expect(s.userMessages.map((m) => m.content)).toEqual(['main'])
    expect(s.peakTokens).toBe(0)
  })

  it('returns null when the read fails part-way', async () => {
    expect(await parseClaudeTranscript(fixture('basic.jsonl'), ID, async () => false)).toBeNull()
  })

  it('caps history at 400 points and keeps the peak', async () => {
    const lines = Array.from({ length: 1000 }, (_, i) => JSON.stringify({
      type: 'assistant',
      timestamp: new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString(),
      message: { id: `msg_${i}`, model: 'claude-opus-5-5', usage: { input_tokens: i === 517 ? 150000 : 1000 + i } },
    }))
    const inMemory: ForEachLine = async (_file, onLine) => {
      lines.forEach(onLine)
      return true
    }
    const s = (await parseClaudeTranscript('synthetic', ID, inMemory))!
    expect(s.tokenHistory).toHaveLength(400)
    expect(Math.max(...s.tokenHistory.map((p) => p.tokens))).toBe(150000)
  })
})

describe('normaliseUserText', () => {
  it.each([
    ['<system-reminder>x', null],
    ['  ', null],
    ['[Request interrupted by user]', null],
    ['hi', 'hi'],
  ])('%s', (input, expected) => {
    expect(normaliseUserText(input)).toBe(expected)
  })
})

describe('listClaudeTranscripts', () => {
  const UUID = '00000000-0000-4000-8000-0000000000aa'
  let tmp: string | undefined

  afterEach(() => {
    if (tmp) fs.rmSync(tmp, { recursive: true, force: true })
    tmp = undefined
  })

  it('lists only top-level UUID-named .jsonl files', async () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'operator-claude-'))
    const proj = path.join(tmp, '-home-dev-project')
    fs.mkdirSync(path.join(proj, UUID, 'subagents'), { recursive: true })
    fs.writeFileSync(path.join(proj, `${UUID}.jsonl`), '')
    fs.writeFileSync(path.join(proj, 'notes.jsonl'), '')
    fs.writeFileSync(path.join(proj, UUID, 'subagents', 'agent-1.jsonl'), '')
    expect((await listClaudeTranscripts(tmp)).map((t) => t.id)).toEqual([UUID])
  })

  it('returns [] for a missing directory', async () => {
    expect(await listClaudeTranscripts('/nonexistent-operator-test-dir')).toEqual([])
  })
})

describe('claudeContextWindow', () => {
  it.each([
    ['claude-opus-5-5', 1000000],
    ['claude-haiku-4-5-20251001', 200000],
    ['claude-sonnet-4-5-20250929', 200000],
    ['claude-opus-4-8', 1000000],
    ['claude-3-7-sonnet-latest', 200000],
    ['gpt-5', undefined],
  ])('%s', (model, expected) => {
    expect(claudeContextWindow(model)).toBe(expected)
  })
})

describe('windowForModels', () => {
  it.each([
    [['claude-opus-5-5'], 2000, { window: 1000000, estimated: false }],
    [['claude-haiku-4-5'], 250000, { window: 1000000, estimated: true }],
    [['claude-next-9'], 50000, { window: 200000, estimated: true }],
    [['claude-next-9'], 300000, { window: 1000000, estimated: true }],
    [['claude-haiku-4-5', 'claude-opus-5-5'], 10, { window: 1000000, estimated: false }],
  ])('%j at %i tokens', (models, peak, expected) => {
    expect(windowForModels(models, peak)).toEqual(expected)
  })
})

describe('parseClaudeSubagents', () => {
  const SUB = 'sub/00000000-0000-4000-8000-000000000002.jsonl'

  it('lists subagents with type, description and usage, largest output first', async () => {
    const agents = await parseClaudeSubagents(fixture(SUB), readLines)
    expect(agents.map((a) => a.agentId)).toEqual(['a1', 'a2'])
    expect(agents[0]).toMatchObject({ type: 'Explore', description: 'Find files', model: 'claude-haiku-5-5', peakTokens: 12000, outputTokens: 40, toolCalls: 1 })
  })

  it('falls back to type "unknown" without a meta file', async () => {
    const agents = await parseClaudeSubagents(fixture(SUB), readLines)
    expect(agents[1]).toMatchObject({ agentId: 'a2', type: 'unknown', outputTokens: 5 })
  })

  it('keeps subagent tokens out of the parent session', async () => {
    const parent = (await parseClaudeTranscript(fixture(SUB), ID, readLines))!
    expect(parent.peakTokens).toBe(3000)
  })

  it('returns [] when there is no subagents folder', async () => {
    expect(await parseClaudeSubagents(fixture('basic.jsonl'), readLines)).toEqual([])
  })
})

/** A transcript held in memory. */
const parseLines = async (...lines: unknown[]): Promise<ParsedClaudeSession> => {
  const source: ForEachLine = async (_file, onLine) => {
    lines.forEach((line) => onLine(typeof line === 'string' ? line : JSON.stringify(line)))
    return true
  }
  return (await parseClaudeTranscript('memory', ID, source))!
}
const answer = (id: string, timestamp: string, more: { usage?: object; content?: unknown[] } = {}) => ({
  type: 'assistant', timestamp, message: { id, model: 'claude-opus-5-5', content: [], usage: { input_tokens: 1 }, ...more },
})

describe('daily', () => {
  const zone = process.env.TZ
  beforeAll(() => () => { if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone })

  it('counts each request on its local day', async () => {
    process.env.TZ = 'America/New_York'
    const { daily } = await parseLines(
      answer('a', '2026-01-02T04:59:00Z', { usage: { input_tokens: 1, cache_read_input_tokens: 20, cache_creation_input_tokens: 300, output_tokens: 7 } }),
      answer('b', '2026-01-02T05:01:00Z', { usage: { input_tokens: 2, output_tokens: 8 } }),
    )
    expect(daily).toEqual([
      { date: '2026-01-01', inputTokens: 321, outputTokens: 7 },
      { date: '2026-01-02', inputTokens: 2, outputTokens: 8 },
    ])
  })

  it('follows the clocks when they change', async () => {
    process.env.TZ = 'America/New_York'
    // The night of 7 to 8 March starts at UTC-5 and ends at UTC-4.
    const { daily } = await parseLines(
      answer('a', '2026-03-08T04:59:00Z'), answer('b', '2026-03-08T05:01:00Z'),
      answer('c', '2026-03-09T03:59:00Z'), answer('d', '2026-03-09T04:01:00Z'),
    )
    expect(daily.map(({ date, inputTokens }) => [date, inputTokens])).toEqual([['2026-03-07', 1], ['2026-03-08', 2], ['2026-03-09', 1]])
  })

  it('counts a message split over three lines once', async () => {
    const line = answer('a', '2026-01-02T12:00:00Z', { usage: { input_tokens: 5, output_tokens: 6 } })
    expect((await parseLines(line, line, line)).daily).toEqual([expect.objectContaining({ inputTokens: 5, outputTokens: 6 })])
  })
})

describe('totals', () => {
  const use = (input_tokens: number, output_tokens: number) => ({ usage: { input_tokens, output_tokens } })
  const costState = (modelUsage: object) => ({ type: 'cost-state', totalCostUSD: 1, modelUsage })

  it('are never below what the requests add up to, and always those of the models together', async () => {
    // After a resume, Claude Code can begin its own count again.
    const { cost } = await parseLines(
      answer('a', '2026-01-02T12:00:00Z', use(500, 50)), costState({ 'claude-opus-5-5': { inputTokens: 20, outputTokens: 2, costUSD: 1 } }),
    )
    expect(cost).toMatchObject({ inputTokens: 500, outputTokens: 50, byModel: [{ model: 'claude-opus-5-5', outputTokens: 50, costUSD: 1 }] })
  })

  it('take a model with a long context for the same model', async () => {
    const { cost } = await parseLines(
      answer('a', '2026-01-02T12:00:00Z', use(500, 50)), costState({ 'claude-opus-5-5[1m]': { inputTokens: 600, outputTokens: 60, costUSD: 1 } }),
    )
    expect(cost.byModel).toEqual([{ model: 'claude-opus-5-5', inputTokens: 600, outputTokens: 60, cacheReadTokens: 0, cacheCreationTokens: 0, costUSD: 1 }])
  })
})

describe('output tokens', () => {
  it('takes the largest figure when the lines of a message disagree', async () => {
    const line = (output_tokens: number) => answer('a', '2026-01-02T12:00:00Z', { usage: { input_tokens: 5, output_tokens } })
    const s = await parseLines(line(1), line(400), line(400), line(2))
    expect(s.cost).toMatchObject({ inputTokens: 5, outputTokens: 400, byModel: [{ outputTokens: 400 }] })
    expect(s.daily).toEqual([expect.objectContaining({ inputTokens: 5, outputTokens: 400 })])
    expect(s.tokenHistory).toHaveLength(1)
  })
})

describe('activity', () => {
  const tool = (name: string, input: object = {}) => ({ type: 'tool_use', name, input })

  it('counts tools, files and skills, each with its last time', async () => {
    const { activity } = await parseLines(
      answer('a', '2026-01-02T12:00:00Z', { content: [tool('Edit', { file_path: '/p/a.ts' }), tool('Skill', { skill: 'tidy' })] }),
      answer('b', '2026-01-02T12:01:00Z', { content: [tool('Skill', { skill: 'tidy' }), tool('Skill', { skill: 'pack:notes' })] }),
      answer('c', '2026-01-02T12:02:00Z', { content: [tool('Write', { file_path: '/p/a.ts' })] }),
      answer('d', '2026-01-02T12:03:00Z', { content: [tool('Read')] }),
    )
    expect(activity).toEqual({
      tools: { count: 6, lastAt: '2026-01-02T12:03:00.000Z' },
      files: { count: 1, lastAt: '2026-01-02T12:02:00.000Z' },
      skills: [
        { name: 'tidy', count: 2, lastAt: '2026-01-02T12:01:00.000Z' },
        { name: 'pack:notes', count: 1, lastAt: '2026-01-02T12:01:00.000Z' },
      ],
    })
  })

  it('counts a skill the person typed, but not other commands', async () => {
    expect((await parse('skills.jsonl')).activity.skills).toEqual([
      { name: 'say-hi', count: 2, lastAt: '2026-01-01T00:00:07.000Z' },
    ])
  })
})

describe('odd lines', () => {
  it('ignores times and amounts that make no sense', async () => {
    const s = await parseLines(
      answer('a', 'yesterday', { usage: { input_tokens: -5, output_tokens: 'many' } }),
      answer('b', '2026-01-02T12:00:00Z', { usage: { input_tokens: 5 } }),
      { type: 'assistant', message: 7 }, 'null "type":"user"', '[] "type":"user"', '{"type":"user","message":{"content":[null]}}',
    )
    expect(s).toMatchObject({ createdAt: '2026-01-02T12:00:00.000Z', updatedAt: '2026-01-02T12:00:00.000Z', peakTokens: 5 })
    expect(s.cost).toMatchObject({ inputTokens: 5, outputTokens: 0 })
  })
})

it.each(fs.readdirSync(fixture('')).filter((name) => name.endsWith('.jsonl')))('says the same of %s when asked after every line', async (name) => {
  const reader = transcriptReader(ID)
  const answers: [ParsedClaudeSession, string][] = []
  await readLines(fixture(name), (text) => {
    reader.line(text)
    const answer = reader.result()
    answers.push([answer, JSON.stringify(answer.counts.byModel.size) + JSON.stringify([...answer.counts.byDay]) + JSON.stringify(answer)])
  })
  expect(reader.result()).toEqual(await parseClaudeTranscript(fixture(name), ID, readLines))
  // And no earlier answer changed afterwards, but for the model that answered a prompt.
  const plain = (text: string) => text.replaceAll(/,"model":"[^"]*"/g, '')
  for (const [answer, before] of answers) {
    expect(plain(JSON.stringify(answer.counts.byModel.size) + JSON.stringify([...answer.counts.byDay]) + JSON.stringify(answer))).toBe(plain(before))
  }
})
