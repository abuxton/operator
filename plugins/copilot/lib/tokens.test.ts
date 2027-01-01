import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { parseEvents, type ParsedEvents } from './events'
import { parseLog } from './logs'
import { resolveTokens } from './tokens'

const fixture = (name: string) => fileURLToPath(new URL(`../__fixtures__/${name}`, import.meta.url))
const events = async (name: string, over: Partial<ParsedEvents> = {}) => ({ ...(await parseEvents(fixture(`session-state/${name}/events.jsonl`)))!, ...over })
const stored = { peak: 5000, window: 128000, estimated: false }
const compaction = { timestamp: '2026-01-01T10:00:00.000Z', before: 102_400, forced: false }

describe('resolveTokens', () => {
  it('takes the highest point before a compaction, and the window from the model', async () => {
    expect(resolveTokens({ events: await events('compactions'), stored })).toMatchObject({
      from: 'events', peak: 162697, initial: 15000, window: 200_000, estimated: true,
      history: [{ tokens: 15000 }, { tokens: 162697 }, { tokens: 150000 }],
      compactions: [{ forced: false, triggerUtilisation: 81.3485, summary: 'Built the thing.' }, { forced: true, triggerUtilisation: 75 }],
    })
  })

  it('guesses the window of a model it does not know from where it compacted, but not from where it stopped', async () => {
    const unknown = { compactionModel: undefined, lastModel: 'brand-new', selectedModel: undefined, samples: [] }
    expect(resolveTokens({ events: await events('compactions', { ...unknown, compactions: [compaction] }) }))
      .toMatchObject({ peak: 102_400, window: 128_000, estimated: true })
    const stopped = resolveTokens({ events: await events('shutdown-only', { ...unknown, shutdown: { timestamp: compaction.timestamp, tokens: 102_400 } }) })
    expect(stopped).toMatchObject({ peak: 102_400 })
    expect(stopped.window).toBeUndefined()
  })

  it('uses the last figure of a session that only shut down', async () => {
    expect(resolveTokens({ events: await events('shutdown-only') })).toMatchObject({ peak: 24000, initial: 12000, window: 128_000, compactions: [] })
  })

  it('prefers what was measured to the estimate written at shutdown', async () => {
    expect(resolveTokens({ events: await events('measured') })).toMatchObject({
      from: 'events', peak: 48000, initial: 30000, window: 128_000, estimated: false, history: [{ utilisation: 30000 / 1280 }, {}, {}],
    })
  })

  it('puts the process logs first', async () => {
    const log = (await parseLog(fixture('logs/process-1767261600000-1111.log'), 0))!.get('old-logs')
    expect(resolveTokens({ log, events: await events('compactions'), stored })).toMatchObject({
      from: 'log', peak: 103680, initial: 31211, window: 128_000, estimated: false, compactions: [{ tokensSaved: 70000 }],
    })
    // Newer logs say when it compacted, but not how full it was.
    expect(resolveTokens({ log: { ...log!, samples: [] }, events: await events('compactions') }))
      .toMatchObject({ from: 'events', peak: 162697, compactions: [{ tokensSaved: 70000 }] })
  })

  it('falls back to what was saved, then to nothing', async () => {
    expect(resolveTokens({ events: await events('old-logs'), stored })).toMatchObject({ from: 'stored', ...stored, history: [], compactions: [] })
    expect(resolveTokens({ events: await events('old-logs') })).toMatchObject({ from: 'none', peak: 0 })
  })

  it('keeps the peak when it thins out a long history', async () => {
    const samples = Array.from({ length: 5000 }, (_, i) => ({ timestamp: compaction.timestamp, tokens: i === 2501 ? 99_000 : 10, limit: 128_000 }))
    const { history } = resolveTokens({ events: await events('measured', { samples }) })
    expect(history.length).toBeLessThanOrEqual(400)
    expect(Math.max(...history.map(({ tokens }) => tokens))).toBe(99_000)
  })
})
