import type { SessionRecord } from './contract'

/** What the sums need of a session, on disk or remembered. */
export interface Counted extends Pick<SessionRecord, 'cwd' | 'createdAt' | 'updatedAt' | 'daily' | 'usage'> {
  key: string
  agent: string
  platforms: string[]
}

/** Local dates such as `2026-12-31`, both included. Without `from` it goes back to the beginning. */
export interface Range { from: string | null; to: string }

/** Input is mostly the conversation sent again and again, so it is far larger than output. Nothing adds the two up. */
export type Measure = 'input' | 'output'

const two = (part: number) => String(part).padStart(2, '0')
/** The date where the person is. */
export function localDay(time: string | number): string {
  const date = new Date(time)
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

// Dates are counted in UTC, where every day has 24 hours.
const utc = (date: string) => Date.parse(`${date}T00:00:00Z`)
const DAY = 24 * 60 * 60_000
export const addDays = (date: string, days: number): string => new Date(utc(date) + days * DAY).toISOString().slice(0, 10)
/** 0 for Monday to 6 for Sunday. */
export const weekdayOf = (date: string): number => (new Date(utc(date)).getUTCDay() + 6) % 7

function datesIn(from: string, to: string): string[] {
  return Array.from({ length: Math.max(0, Math.round((utc(to) - utc(from)) / DAY) + 1) }, (_, n) => addDays(from, n))
}

export const lastDays = (days: number, today: string): Range => ({ from: addDays(today, 1 - days), to: today })
const isIn = ({ from, to }: Range, date: string) => (from === null || date >= from) && date <= to

/** One list. A session that is on disk counts as it is there. */
export function countOnce(onDisk: Counted[], remembered: Counted[]): Counted[] {
  const here = new Set(onDisk.map(({ key }) => key))
  return [...onDisk, ...remembered.filter(({ key }) => !here.has(key))]
}

/** The days it did something. Without daily numbers, those it began and last changed on. */
export const activeDays = ({ daily, createdAt, updatedAt }: Counted): string[] =>
  [...new Set(daily?.length ? daily.map(({ date }) => date) : [localDay(createdAt), localDay(updatedAt)])]

export const inRange = <T extends Counted>(sessions: T[], range: Range): T[] =>
  sessions.filter((session) => activeDays(session).some((date) => isIn(range, date)))

type Day = NonNullable<Counted['daily']>[number]
const daysIn = ({ daily = [] }: Counted, range: Range): Day[] => daily.filter(({ date }) => isIn(range, date))
/** A rough total isn't split, so it counts whole in either. */
const measured = (day: Day, measure: Measure): number =>
  (day.estimated ? day.totalTokens : measure === 'input' ? day.inputTokens : day.outputTokens)

const usedBy = ({ usage }: Counted, measure: Measure): number => (!usage ? 0 : measure === 'input' ? inputOf(usage) : usage.outputTokens)

/**
 * The tokens that an agent has only in a session's total, such as those for making its title, so nobody can say on
 * which day. They are in the range if the whole session is.
 */
function undatedIn(session: Counted, range: Range, measure: Measure): number {
  const { daily = [] } = session
  if (daily.some(({ estimated }) => estimated) || !activeDays(session).every((date) => isIn(range, date))) return 0
  return Math.max(0, usedBy(session, measure) - daily.reduce((sum, day) => sum + measured(day, measure), 0))
}

const tokensOf = (session: Counted, range: Range, measure: Measure): number =>
  daysIn(session, range).reduce((sum, day) => sum + measured(day, measure), undatedIn(session, range, measure))

/** What whole sessions have beyond what counts in the range: other days, and tokens that may be from any of them. */
export const outsideRange = (sessions: Counted[], range: Range, measure: Measure): number =>
  sessions.filter(({ daily = [] }) => !daily.some(({ estimated }) => estimated))
    .reduce((sum, session) => sum + Math.max(0, usedBy(session, measure) - tokensOf(session, range, measure)), 0)

/**
 * The tokens in the range. `undated` says how much of them has no day. `rough` is from agents that only estimate a
 * total, and is in none of the others.
 */
export function tokensIn(sessions: Counted[], range: Range): { input: number; output: number; rough: number; undated: Record<Measure, number> } {
  const undated = (measure: Measure) => sessions.reduce((sum, session) => sum + undatedIn(session, range, measure), 0)
  const sum = { input: undated('input'), output: undated('output'), rough: 0, undated: { input: undated('input'), output: undated('output') } }
  for (const day of sessions.flatMap((session) => daysIn(session, range))) {
    if (day.estimated) sum.rough += day.totalTokens
    else {
      sum.input += day.inputTokens
      sum.output += day.outputTokens
    }
  }
  return sum
}

/** What is only known for whole sessions. `costUSD` is null when no session reported one. */
export function usageTotals(sessions: Counted[]): {
  costUSD: number | null; withCost: number; withoutCost: number; withUsage: number; cacheReadShare: number | null
} {
  const usages = sessions.flatMap(({ usage }) => usage ?? [])
  const costs = usages.flatMap(({ totalCostUSD }) => totalCostUSD ?? [])
  const fromCache = usages.reduce((sum, { cacheReadTokens }) => sum + cacheReadTokens, 0)
  const input = usages.reduce((sum, usage) => sum + inputOf(usage), 0)
  return {
    costUSD: costs.length ? costs.reduce((sum, cost) => sum + cost, 0) : null,
    withCost: costs.length,
    withoutCost: sessions.length - costs.length,
    withUsage: usages.length,
    cacheReadShare: input ? fromCache / input : null,
  }
}

const inputOf = (tokens: { inputTokens: number; cacheReadTokens: number; cacheCreationTokens: number }) =>
  tokens.inputTokens + tokens.cacheReadTokens + tokens.cacheCreationTokens

export interface DayTokens {
  date: string
  perAgent: Record<string, number>
  /** The agents with a rough total in this day. */
  estimated: string[]
}

/** The first day with tokens. */
export const firstDay = (sessions: Counted[]): string | undefined =>
  sessions.flatMap(({ daily = [] }) => daily.map(({ date }) => date)).reduce<string | undefined>((first, date) => (first && first < date ? first : date), undefined)

/** Every day of the range, also those without anything. */
export function byDay(sessions: Counted[], range: Range, measure: Measure): DayTokens[] {
  const from = range.from ?? firstDay(sessions)
  if (!from) return []
  const days = new Map(datesIn(from, range.to).map((date): [string, DayTokens] => [date, { date, perAgent: {}, estimated: [] }]))
  for (const session of sessions) {
    for (const day of session.daily ?? []) {
      const sum = days.get(day.date)
      if (!sum) continue
      sum.perAgent[session.agent] = (sum.perAgent[session.agent] ?? 0) + measured(day, measure)
      if (day.estimated && !sum.estimated.includes(session.agent)) sum.estimated.push(session.agent)
    }
  }
  return [...days.values()]
}

/** One bar: a project or a model. */
export interface Share {
  id: string
  name: string
  tokens: number
  /** Some of it is a rough total. */
  rough: boolean
  costUSD: number | null
  sessions: number
}

function addUp(parts: Omit<Share, 'sessions'>[]): Share[] {
  const shares = new Map<string, Share>()
  for (const { tokens, rough, costUSD, ...part } of parts) {
    const sum = shares.get(part.id) ?? { ...part, tokens: 0, rough: false, costUSD: null, sessions: 0 }
    sum.tokens += tokens
    sum.rough ||= rough
    if (costUSD !== null) sum.costUSD = (sum.costUSD ?? 0) + costUSD
    sum.sessions++
    shares.set(part.id, sum)
  }
  return [...shares.values()].sort((a, b) => b.tokens - a.tokens || (a.id < b.id ? -1 : 1))
}

const folders = (path: string) => path.split(/[/\\]/).filter(Boolean)

/** Tokens in the range per project folder, largest first. The cost is that of whole sessions. */
export function byProject(sessions: Counted[], range: Range, measure: Measure): Share[] {
  const shares = addUp(inRange(sessions, range).map((session) => {
    return {
      id: session.cwd?.replace(/(.)[/\\]+$/, '$1') ?? '',
      name: '',
      tokens: tokensOf(session, range, measure),
      rough: daysIn(session, range).some(({ estimated }) => estimated),
      costUSD: session.usage?.totalCostUSD ?? null,
    }
  }))
  // The last folder's name, and the one above it for two that share a name.
  const last = (id: string, parts: number) => folders(id).slice(-parts).join('/') || id || 'No folder'
  const taken = shares.map(({ id }) => last(id, 1))
  return shares.map((share, at) => ({ ...share, name: last(share.id, taken.filter((name) => name === taken[at]).length > 1 ? 2 : 1) }))
}

/** Each model over these whole sessions, largest first. */
export const byModel = (sessions: Counted[], measure: Measure): Share[] =>
  addUp(sessions.flatMap(({ usage }) => usage?.byModel ?? []).map((model) => ({
    id: model.model,
    name: model.model,
    tokens: measure === 'input' ? inputOf(model) : model.outputTokens,
    rough: false,
    costUSD: model.costUSD ?? null,
  })))

export interface ActiveDay { date: string; count: number; level: 0 | 1 | 2 | 3 | 4 }

/** How many sessions were active on each day, in whole weeks from a Monday up to today. */
export function activityGrid(sessions: Counted[], weeks: number, today: string): ActiveDay[] {
  const counts = new Map<string, number>()
  for (const date of sessions.flatMap(activeDays)) counts.set(date, (counts.get(date) ?? 0) + 1)
  const dates = datesIn(addDays(today, -weekdayOf(today) - 7 * (weeks - 1)), today)
  // At least 4, so a day with one session isn't a busy one.
  const most = dates.reduce((max, date) => Math.max(max, counts.get(date) ?? 0), 4)
  return dates.map((date) => {
    const count = counts.get(date) ?? 0
    return { date, count, level: Math.ceil((count / most) * 4) as ActiveDay['level'] }
  })
}

/** How many sessions started in each hour of the day, where the person is. */
export function byHour(sessions: Counted[], range: Range): number[] {
  const hours = new Array<number>(24).fill(0)
  for (const { createdAt } of sessions) if (isIn(range, localDay(createdAt))) hours[new Date(createdAt).getHours()]++
  return hours
}

/** How many sessions were active on each weekday, Monday first. */
export function byWeekday(sessions: Counted[], range: Range): number[] {
  const days = new Array<number>(7).fill(0)
  for (const date of sessions.flatMap(activeDays)) if (isIn(range, date)) days[weekdayOf(date)]++
  return days
}
