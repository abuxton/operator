import type { SessionRecord } from './contract'

/** `1.2K`, `46K`, `1.3M`. */
export function formatTokens(tokens: number): string {
  if (tokens < 1000) return String(Math.round(tokens))
  const [value, unit] = tokens < 999_500 ? [tokens / 1000, 'K'] : [tokens / 1e6, 'M']
  return `${value < 10 ? Math.round(value * 10) / 10 : Math.round(value)}${unit}`
}

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
export const formatUSD = (amount: number): string => (amount > 0 && amount < 0.01 ? '<$0.01' : dollars.format(amount))

/** How long before `now` a time was, such as `5m ago`. */
export function formatAgo(time: string, now: number): string {
  const minutes = Math.floor((now - Date.parse(time)) / 60_000)
  if (!(minutes >= 1)) return 'now'
  if (minutes < 60) return `${minutes}m ago`
  return minutes < 24 * 60 ? `${Math.floor(minutes / 60)}h ago` : `${Math.floor(minutes / (24 * 60))}d ago`
}

/** How much of the context window was in use at most. The text starts with `~` when the window's size is a guess. */
export function contextShare(context: SessionRecord['context']): { share: number; text: string } | null {
  if (!context?.window) return null
  const share = context.peak / context.window
  return { share, text: `${context.estimated ? '~' : ''}${Math.round(share * 100)}%` }
}

/** The last folder of a path. */
export const folderName = (path?: string): string | undefined => path?.split(/[/\\]/).filter(Boolean).at(-1)

// Dates without a time are read in UTC, so they stay what they are everywhere.
const dateFormat = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options })
  return (date: string): string => format.format(new Date(`${date}T00:00:00Z`))
}
/** `Tuesday 8 December`. */
export const formatDay = dateFormat({ weekday: 'long', day: 'numeric', month: 'long' })
/** `8 Dec`. */
export const formatShortDay = dateFormat({ day: 'numeric', month: 'short' })
/** `8 December 2026`. */
export const formatDate = dateFormat({ day: 'numeric', month: 'long', year: 'numeric' })
/** `1 session`, `5 sessions`, `no sessions`. */
export const formatSessions = (count: number): string => `${count || 'no'} session${count === 1 ? '' : 's'}`
