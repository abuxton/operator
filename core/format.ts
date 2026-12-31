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
