import yaml from 'js-yaml'
import type { SessionRecord } from '../../../core/contract'

export interface Workspace {
  title?: string
  cwd?: string
  repository?: string
  branch?: string
  createdAt?: string
  updatedAt?: string
  /** The apps it was used from, by Copilot's own names for them: the one that started it, then the last. */
  clients: string[]
}

const isoTime = (value?: string) => {
  const time = value ? Date.parse(value) : NaN
  return Number.isNaN(time) ? undefined : new Date(time).toISOString()
}

/** What a session's workspace.yaml says about it. */
export function parseWorkspace(source: string): Workspace {
  let raw: Record<string, unknown> = {}
  try {
    // This schema leaves every value as text, so that a branch called `true` stays one.
    const loaded = yaml.load(source, { schema: yaml.FAILSAFE_SCHEMA })
    if (loaded && typeof loaded === 'object') raw = loaded as Record<string, unknown>
  } catch { /* half written, perhaps: the events say enough to go on with */ }
  const text = (...keys: string[]) =>
    keys.map((key) => raw[key]).find((value): value is string => typeof value === 'string' && value.trim() !== '')
  return {
    title: text('summary', 'name'),
    cwd: text('cwd'),
    repository: text('repository'),
    branch: text('branch'),
    createdAt: isoTime(text('created_at', 'createdAt')),
    updatedAt: isoTime(text('updated_at', 'updatedAt')),
    clients: [text('client_name'), text('last_client_name')].filter((client) => client !== undefined),
  }
}

/** Tags for the apps we know. */
export function clientBadges(clients: string[]): string[] {
  const badge = (client: string) => (client === 'github/cli' ? 'CLI' : client.startsWith('vscode') ? 'VS CODE' : undefined)
  return [...new Set(clients.map(badge).filter((name) => name !== undefined))]
}

/** Where a session runs, from the app that used it last. */
export function placeOf(clients: string[]): SessionRecord['where'] {
  const [badge] = clientBadges(clients.slice(-1))
  return badge === 'CLI' ? 'terminal' : badge === 'VS CODE' ? 'editor' : undefined
}

/** The files listed in rewind-snapshots/index.json, which older versions kept. */
export function parseRewindFiles(source: string): string[] {
  try {
    return Object.values(JSON.parse(source)?.filePathMap ?? {}).filter((file) => typeof file === 'string')
  } catch {
    return []
  }
}

/**
 * What carries a session on in a terminal. Copilot finds it by id from any folder.
 * `home` is its data folder, when a terminal wouldn't look there by itself.
 */
export function resumeCommand({ id, home, system = process.platform }: { id: string; home?: string; system?: NodeJS.Platform }): string | undefined {
  const resume = `copilot --resume=${id}`
  // No way of setting a variable works in both of its shells.
  if (!home || system === 'win32') return resume
  // A line break or a terminal code in a folder's name could run something as it is pasted.
  if (/\p{Cc}/u.test(home)) return undefined
  return `COPILOT_HOME='${home.replaceAll("'", `'\\''`)}' ${resume}`
}
