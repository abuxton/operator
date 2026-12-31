// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import type { SessionDetail } from '../../../core/contract'
import type { ParsedEvents, Sample } from './events'
import type { LogTokens } from './logs'

export interface SavedTokens { peak: number; initial?: number; window?: number; estimated: boolean }
export interface TokenStats extends SavedTokens {
  from: 'log' | 'events' | 'stored' | 'none'
  history: SessionDetail['tokenHistory']
  compactions: SessionDetail['compactions']
}

/** Copilot compacts in the background at about this share of the window. */
const COMPACTION_THRESHOLD = 0.8
const KNOWN_WINDOWS = [128_000, 168_000, 200_000, 272_000, 922_000, 1_000_000]
/** Keep what goes to the window small: a long session has thousands of requests. */
const MAX_HISTORY = 400

/**
 * gridwatch's table. Copilot gives a model a smaller window than its maker does and changes it over
 * time (claude-haiku-4.5 had 128,000 in 1.0.122), so what this says is always an estimate.
 */
function contextWindowForModel(model?: string): number | undefined {
  const name = model?.toLowerCase() ?? ''
  if (name.startsWith('claude-')) return 200_000
  if (name.startsWith('gpt-5')) return 272_000
  if (name.startsWith('gpt-4')) return 128_000
  if (name.startsWith('gemini')) return 1_000_000
}

const snapContextWindow = (size: number): number =>
  KNOWN_WINDOWS.reduce((best, known) => (Math.abs(known - size) < Math.abs(best - size) ? known : best))

const highest = <T extends { tokens: number }>(points: T[]): T => points.reduce((max, point) => (point.tokens > max.tokens ? point : max))

function toHistory(samples: Sample[], window?: number): TokenStats['history'] {
  const points = samples
    .map(({ timestamp, tokens, limit = window }) => ({ timestamp, tokens, utilisation: limit ? (tokens / limit) * 100 : 0 }))
    .sort((a, b) => (a.timestamp < b.timestamp ? -1 : a.timestamp > b.timestamp ? 1 : 0))
  if (points.length <= MAX_HISTORY) return points
  const size = points.length / MAX_HISTORY
  return Array.from({ length: MAX_HISTORY }, (_, i) => highest(points.slice(Math.floor(i * size), Math.floor((i + 1) * size))))
}

/**
 * How full a session's context got. The process logs come first, then the session's events, then what
 * was saved earlier, as in gridwatch.
 */
export function resolveTokens({ log, events, stored }: { log?: LogTokens; events: ParsedEvents; stored?: SavedTokens }): TokenStats {
  if (log?.samples.length) {
    const { tokens: peak, limit: window } = highest(log.samples)
    const history = toHistory(log.samples, window)
    return { from: 'log', peak, initial: history[0].tokens, window, estimated: false, history, compactions: log.compactions }
  }

  const { baseline, compactions, shutdown, startedAt = '' } = events
  const before = compactions.map(({ timestamp, before: tokens, limit }): Sample => ({ timestamp, tokens, limit }))
  // Newer versions measure the context as they go. What they write at shutdown is their own estimate, and
  // was twice what the model had been sent in the sessions checked, so it only counts without the rest.
  const measured = events.samples.length > 0
  const samples = measured ? [...events.samples, ...before] : [
    ...(baseline ? [{ timestamp: startedAt, tokens: baseline }] : []), ...before, ...(shutdown ? [shutdown] : []),
  ].map(({ timestamp, tokens, limit }: Sample) => ({ timestamp, tokens, limit }))

  if (measured || compactions.length || shutdown) {
    const top = highest(samples)
    const recorded = top.limit ?? samples.filter(({ limit }) => limit).at(-1)?.limit
    const compactedAt = Math.max(0, ...compactions.map((compaction) => compaction.before))
    const window = recorded
      ?? contextWindowForModel(events.compactionModel ?? shutdown?.model ?? events.lastModel ?? events.selectedModel)
      ?? (compactedAt ? snapContextWindow(compactedAt / COMPACTION_THRESHOLD) : undefined)
    const history = toHistory(samples, window)
    return {
      from: 'events', peak: top.tokens, initial: (measured ? undefined : baseline) ?? history[0].tokens, window,
      estimated: window !== undefined && !recorded, history,
      compactions: log?.compactions.length ? log.compactions : compactions.map(({ before: tokens, limit = window, ...rest }) =>
        ({ ...rest, triggerUtilisation: limit ? (tokens / limit) * 100 : 0 })),
    }
  }
  if (stored) return { from: 'stored', ...stored, history: [], compactions: [] }
  return { from: 'none', peak: 0, estimated: false, history: [], compactions: [] }
}
