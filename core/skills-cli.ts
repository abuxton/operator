import { z } from 'zod'

/** The version of the `skills` tool that Operator runs, never just the latest. Before raising it, repeat the checks in docs/plans/15-install-skills.md. */
export const SKILLS_VERSION = '1.13.1'
/** What that version needs. */
export const NODE_LEAST = '22.20.0'

/** Where skills come from. A folder's path is whole. */
export interface SkillSource { kind: 'github' | 'git' | 'folder'; source: string }

const REPOSITORY = /^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9_.][A-Za-z0-9_.-]*$/
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001F\u007F]/

/** Reads what the person typed: `owner/repo`, an https address or a folder. Anything that the tool could take for an option is refused. */
export function parseSource(typed: string, home: string): SkillSource | { problem: string } {
  const text = typed.trim()
  if (!text) return { problem: 'Name a repository, such as owner/repo, or a folder.' }
  if (CONTROL.test(text)) return { problem: 'This has characters in it that no address has.' }
  if (text === '~' || text.startsWith('~/')) return { kind: 'folder', source: home + text.slice(1) }
  if (text.startsWith('/') || /^[A-Za-z]:[\\/]/.test(text)) return { kind: 'folder', source: text }
  if (/^https:/i.test(text)) return parseAddress(text)
  if (/^[a-z+]+:|^[\w.-]+@/i.test(text)) return { problem: 'Use the address that starts with https://.' }
  const repository = text.replace(/\.git$/, '')
  if (REPOSITORY.test(repository) && !/\/\.{1,2}$/.test(repository)) return { kind: 'github', source: repository }
  return { problem: 'This is neither owner/repo, nor an address that starts with https://, nor the whole path of a folder.' }
}

function parseAddress(text: string): SkillSource | { problem: string } {
  const url = URL.canParse(text) ? new URL(text) : undefined
  if (!url?.hostname || url.protocol !== 'https:') return { problem: "This address can't be read." }
  if (url.username || url.password) return { problem: 'Leave the name and password out of the address. Git uses the ones it already has.' }
  if (url.search || url.hash) return { problem: 'Leave out what comes after ? or # in the address.' }
  if (url.hostname !== 'github.com') return { kind: 'git', source: url.href.replace(/\/$/, '') }
  const [owner, name, ...rest] = url.pathname.split('/').filter(Boolean)
  const repository = `${owner}/${name?.replace(/\.git$/, '')}`
  if (!name || !REPOSITORY.test(repository)) return { problem: 'This address names no repository.' }
  return { kind: 'github', source: rest.length ? url.href.replace(/\/$/, '') : repository }
}

/** A skill's folder name, which the tool takes as its name too. Its own name can have spaces, or be a pattern. */
export const isSkillName = (name: string): boolean => /^[a-z0-9][a-z0-9._-]{0,63}$/.test(name)

export type SkillsAction =
  | { do: 'stage'; source: string }
  | { do: 'add'; source: string; skills: string[]; agents: string[]; everywhere: boolean }
  /** No skills means all of them. */
  | { do: 'check'; skills: string[]; everywhere: boolean }
  | { do: 'update' | 'remove'; skills: string[]; everywhere: boolean }

export const quoted = (arg: string) => (/^[\w@%+=:,./-]+$/.test(arg) ? arg : `'${arg.replaceAll("'", "'\\''")}'`)

/** What `npx` gets for an action, and the same as a line for a terminal. */
export function skillsCommand(action: SkillsAction): { args: string[]; shown: string } {
  const args = ['-y', `skills@${SKILLS_VERSION}`, ...wordsOf(action), '--json', '--no-telemetry']
  return { args, shown: ['npx', ...args].map(quoted).join(' ') }
}

function wordsOf(action: SkillsAction): string[] {
  const names = 'skills' in action ? action.skills : []
  for (const name of names) if (!isSkillName(name)) throw new Error(`Operator can't use ${JSON.stringify(name)} as the name of a skill`)
  if ('source' in action && action.source.startsWith('-')) throw new Error("This isn't a source")
  if (action.do === 'stage') return ['add', action.source, '--skill', '*', '--full-depth', '-a', 'universal', '-p', '-y']
  // The person's own settings for the tool can say that everything is global, so it is always said.
  const where = action.everywhere ? '-g' : '-p'
  if (action.do === 'check') return ['check', ...names, where]
  if (!names.length) throw new Error('No skill was named')
  if (action.do !== 'add') return [action.do, ...names, where, '-y']
  if (!action.agents.length || !action.agents.every((agent) => /^[a-z0-9][a-z0-9-]*$/.test(agent))) throw new Error('No agent was named')
  return ['add', action.source, ...names.flatMap((name) => ['--skill', name]), ...action.agents.flatMap((agent) => ['-a', agent]), where, '-y']
}

const finding = z.object({ provider: z.string(), status: z.string().optional(), severity: z.string().optional(), summary: z.string().optional(), reviewUrl: z.string().optional() })
const security = z.object({
  gen: z.string().optional(), socket: z.string().optional(), snyk: z.string().optional(),
  flagged: z.boolean(), findings: z.array(finding).optional(), details: z.string().optional(),
})
/** What skills.sh said about a skill. */
export type Security = z.infer<typeof security>

const why = { reason: z.string().optional(), error: z.string().optional(), code: z.string().optional() }
const RESULTS = {
  add: z.object({ name: z.string().optional(), status: z.enum(['installed', 'skipped', 'failed']), path: z.string().optional(), mode: z.string().optional(), security: security.nullish(), ...why }),
  check: z.object({
    name: z.string().optional(), source: z.string().nullish(), status: z.enum(['up_to_date', 'outdated', 'missing', 'modified', 'skipped', 'failed']),
    modified: z.boolean().optional(), compareUrl: z.string().optional(), ...why,
  }),
  update: z.object({ name: z.string().optional(), status: z.enum(['updated', 'up_to_date', 'skipped', 'failed']), ...why }),
  remove: z.object({ name: z.string().optional(), status: z.enum(['removed', 'not_found', 'skipped', 'failed']), ...why }),
}
type What = keyof typeof RESULTS
export type SkillsResult<W extends What> = z.infer<(typeof RESULTS)[W]> & { name: string }

const LINES_KEPT = 8
// eslint-disable-next-line no-control-regex
const TERMINAL = /\u001B(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007\u001B]*(?:\u0007|\u001B\\)?|[@-Z\\-_])|[\u0000-\u0009\u000B-\u001F\u007F]/g

/** What a program said, without colours and the like. It can use them here too, if the person's settings say so. */
export const plainText = (text: string): string => text.replace(TERMINAL, '')

/** The end of what a program said, as plain text. */
export const lastWords = (text: string): string => plainText(text).split('\n').map((line) => line.trimEnd()).filter(Boolean).slice(-LINES_KEPT).join('\n')

/** What the tool says about each skill. The exit code isn't enough: it is 1 as soon as one of them had a problem. */
export function readResult<W extends What>(what: W, { stdout, stderr }: { code: number | null; stdout: string; stderr: string }): SkillsResult<W>[] {
  let items
  try {
    items = z.array(RESULTS[what]).safeParse(JSON.parse(stdout))
  } catch {
    throw new Error(lastWords(stderr) || lastWords(stdout) || `skills ${what} gave no answer`)
  }
  if (!items.success) throw new Error(`skills ${what} gave an answer that Operator doesn't know`)
  // One without a name is about the whole command.
  const whole = items.data.find(({ name }) => name === undefined)
  if (whole) throw new Error(lastWords(whole.error ?? whole.reason ?? stderr) || `skills ${what} failed`)
  return items.data as SkillsResult<W>[]
}
