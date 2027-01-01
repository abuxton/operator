import { z } from 'zod'
import { firstProblem, pluginId, type PluginManifest } from './contract'

const words = z.string().trim().min(1).max(300)

/** An agent, or one of its platforms, that Operator has no plugin for. They are listed in plugins/support.json. */
const supportEntry = z.strictObject({
  /** What its plugin's agent or platform is, or would be, called. */
  id: z.union([pluginId, z.string().regex(/^[a-z][a-z0-9-]{1,30}\/[a-z0-9][a-z0-9-]{0,30}$/)], 'use "<agent id>" or "<agent id>/<name>"'),
  name: z.string().trim().min(1).max(60),
  status: z.enum(['planned', 'not-yet', 'cannot']),
  why: words,
  instead: words.optional(),
  /** If any of these is there, the person has it. `~` is their home folder. Nothing inside is ever read. */
  looksFor: z.array(z.string().regex(/^(~\/|\/)./, 'start with ~/ or /')).min(1).optional(),
  /** The day someone made sure that it can't be done. */
  checked: z.iso.date().optional(),
}).refine(({ status, checked }) => status !== 'cannot' || checked, { path: ['checked'], message: 'say when someone checked that it can\'t be done' })

const supportList = z.array(supportEntry).refine(
  (list) => new Set(list.map(({ id }) => id)).size === list.length, 'an id is used twice')

export type SupportEntry = z.infer<typeof supportEntry>

/** An entry, and whether it is on this computer. */
export interface OtherAgent extends SupportEntry { found: boolean }

export const STATUS_WORDS: Record<SupportEntry['status'], string> = { planned: 'PLANNED', 'not-yet': 'NOT YET', cannot: "CAN'T" }

export function parseSupport(raw: unknown): SupportEntry[] {
  const result = supportList.safeParse(raw)
  if (!result.success) throw new Error(`plugins/support.json: ${firstProblem(result.error)}`)
  return result.data
}

/** Ids that are listed as having no plugin, but have one. */
export function finished(entries: SupportEntry[], manifests: PluginManifest[]): string[] {
  const provided = new Set(manifests.flatMap(({ contributes }) => contributes.map(({ id }) => id)))
  return entries.map(({ id }) => id).filter((id) => provided.has(id))
}

const letters = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** Whether a name has every word that was typed, or the start of one. */
export function matchesName(name: string, typed: string): boolean {
  const parts = letters(name).split(' ')
  return letters(typed).split(' ').every((word) => parts.some((part) => part.startsWith(word)))
    || letters(name).replaceAll(' ', '').includes(letters(typed).replaceAll(' ', ''))
}

/** What to say after the name of an agent that is on this computer and has no plugin. */
export const foundWords = ({ status }: SupportEntry): string => `Found on this computer. ${{
  planned: 'Support for it is planned.',
  'not-yet': "Operator can't watch it yet.",
  cannot: "Operator can't watch it.",
}[status]}`

/** A new issue with only a title, which the person can still change. */
export const issueLink = (title: string): string => `https://github.com/abuxton/operator/issues/new?title=${encodeURIComponent(title)}`

const SYSTEMS = { darwin: 'macOS', win32: 'Windows', linux: 'Linux' }

/** "macOS and Linux". */
export const systemNames = (os: (keyof typeof SYSTEMS)[]): string => os.map((each) => SYSTEMS[each]).join(' and ')

const cell = (text: string) => text.replaceAll('|', '\\|')
const row = (...cells: string[]) => `| ${cells.map(cell).join(' | ')} |`

/** docs/supported-agents.md. */
export function supportPage(entries: SupportEntry[], manifests: PluginManifest[]): string {
  const platforms = manifests.flatMap(({ id: plugin, contributes }) => contributes.filter((item) => item.kind === 'platform').map((item) => ({ ...item, plugin })))
  return [
    '# Which agents Operator can watch',
    '',
    '<!-- Written by `npm run docs:agents` from the plugins and plugins/support.json. Change those, not this page. -->',
    '',
    'PLUGINS, in the app, shows the same list, and says which of these are on your computer.',
    '',
    '## Works now',
    '',
    'Each name leads to what it needs, what it reads and what to do if something is wrong.',
    '',
    '| Agent | Status | What to know |',
    '|---|---|---|',
    ...platforms.map(({ plugin, name, os, limits }) =>
      row(`[${name}](../plugins/${plugin}/README.md)`, limits ? 'LIMITED' : 'WORKS', [...(os ? [`${systemNames(os)} only.`] : []), ...(limits ?? [])].join(' '))),
    '',
    '## No plugin yet',
    '',
    '| Agent | Status | Why | What to do instead |',
    '|---|---|---|---|',
    ...entries.map(({ name, status, why, instead = '', checked }) =>
      row(name, STATUS_WORDS[status], checked ? `${why} Checked on ${checked}.` : why, instead)),
    '',
    'PLANNED is on the way. NOT YET means that it may be possible, but nobody has looked. CAN\'T means that someone has, and it leaves nothing to read.',
    '',
    'For these agents Operator checks only whether their folder or program is there. It never opens it.',
    '',
    `If yours isn't here, [ask for it](${issueLink('Agent support: ')}).`,
    '',
  ].join('\n')
}
