import type { SessionRecord } from '../../../core/contract'

interface Options { id: string; cwd: string; configDir?: string; system?: NodeJS.Platform }

const quote = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`

/** What carries a session on in a terminal. Claude Code only finds one from the folder it was started in. */
export function resumeCommand({ id, cwd, configDir, system = process.platform }: Options): string | undefined {
  const resume = `claude --resume ${id}`
  // No quoting works in both of its shells, and the folder is shown beside the command.
  if (system === 'win32') return resume
  // A line break or a terminal code in a folder's name could run something as it is pasted.
  if (/\p{Cc}/u.test(cwd + (configDir ?? ''))) return undefined
  return `${cwd && `cd ${quote(cwd)} && `}${configDir ? `CLAUDE_CONFIG_DIR=${quote(configDir)} ` : ''}${resume}`
}

const PLACES: Record<string, SessionRecord['where']> = { CLI: 'terminal', DESKTOP: 'desktop', 'VS CODE': 'editor', CLOUD: 'cloud' }
/** Where a session used from that app runs. Undefined for one that could be anywhere, such as a program made with the SDK. */
export const placeOf = (entrypoint: string) => PLACES[startedFrom(entrypoint) ?? '']

/** A tag for the app that Claude Code says a session was used from. Undefined for one we don't know. */
export function startedFrom(entrypoint: string): string | undefined {
  if (entrypoint === 'cli') return 'CLI'
  if (entrypoint === 'claude-desktop') return 'DESKTOP'
  if (entrypoint === 'claude-vscode') return 'VS CODE'
  if (entrypoint.startsWith('sdk-')) return 'SDK'
  if (entrypoint.startsWith('remote')) return 'CLOUD'
}
