// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
//
// Until about 1.0.70, Copilot wrote how full the context was to logs/process-<ms>-<pid>.log and nowhere
// else, and it deletes those logs after about two weeks. Newer logs no longer have the figures.
import type { SessionDetail } from '../../../core/contract'
import { forEachLine, type ForEachLine } from '../../../core/session-files'
import type { Sample } from './events'

type CompactionEvent = SessionDetail['compactions'][number]
export interface LogTokens { samples: Sample[]; compactions: CompactionEvent[] }

/** When the process of a log started, from the log's name. */
export const logStart = (name: string): number | undefined => {
  const found = /^process-(\d+)-\d+\.log$/.exec(name)
  return found ? Number(found[1]) : undefined
}

/**
 * What one log says about each session. Its figures don't name their session, so each goes to the one
 * that was open at the time, and to none if none was. Null if the read failed part-way.
 */
export async function parseLog(file: string, startedAt: number, readLines: ForEachLine = forEachLine): Promise<Map<string, LogTokens> | null> {
  const found = new Map<string, LogTokens>()
  const pending = new Map<string, CompactionEvent>()
  let current: string | undefined
  const entry = (id: string) => {
    if (!found.has(id)) found.set(id, { samples: [], compactions: [] })
    return found.get(id)!
  }

  const complete = await readLines(file, (line) => {
    const session = /\b(Registering|Unregistering) foreground session: ([\w.-]+)/.exec(line)
    if (session) {
      if (session[1] === 'Registering') current = session[2]
      else if (current === session[2]) current = undefined
      return
    }
    if (!current) return
    const timestamp = /\d{4}-\d{2}-\d{2}T[\d:.]+Z/.exec(line)?.[0] ?? new Date(startedAt).toISOString()

    // CompactionProcessor: Utilization 24.4% (31211/128000 tokens) below threshold 80%
    const used = /Utiliz[ae]tion\s+[\d.]+%\s+\((\d+)\/(\d+)\s+tokens\)/.exec(line)
    if (used) {
      entry(current).samples.push({ timestamp, tokens: Number(used[1]), limit: Number(used[2]) || undefined })
      return
    }
    const start = /Context at ([\d.]+)% utilization(\s*\(forced\))?\s*-\s*starting background compaction/.exec(line)
    if (start) {
      pending.set(current, { timestamp, triggerUtilisation: Number(start[1]), forced: Boolean(start[2]) })
      return
    }
    const open = pending.get(current)
    const checkpoint = /Persisted checkpoint #\d+:\s*(.+)/.exec(line)
    if (checkpoint && open) {
      open.summary = checkpoint[1].trim()
      return
    }
    const end = /Compaction complete - replaced (\d+) messages with summary \+ (\d+) new messages, saved ~(\d+) tokens/.exec(line)
    if (end) {
      entry(current).compactions.push({
        ...(open ?? { timestamp, triggerUtilisation: 0, forced: false }),
        messagesReplaced: Number(end[1]), newMessages: Number(end[2]), tokensSaved: Number(end[3]),
      })
      pending.delete(current)
    }
  })
  if (!complete) return null
  for (const [id, unfinished] of pending) entry(id).compactions.push(unfinished)
  return found
}

/** Joins what several logs, oldest first, say about each session. */
export function mergeLogs(logs: Map<string, LogTokens>[]): Map<string, LogTokens> {
  const all = new Map<string, LogTokens>()
  for (const log of logs) {
    for (const [id, { samples, compactions }] of log) {
      const before = all.get(id)
      all.set(id, { samples: [...before?.samples ?? [], ...samples], compactions: [...before?.compactions ?? [], ...compactions] })
    }
  }
  return all
}
