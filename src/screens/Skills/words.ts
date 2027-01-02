import type { Taken } from '../../../core/installing'
import type { PackageFact, StagedPackage } from '../../../core/packages'
import type { ReviewState, Skill } from '../../../core/skills'
import type { LeftOut, NotChecked } from '../../../core/staging'

export const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`

export const REVIEW: Record<ReviewState, string> = { never: 'NOT REVIEWED', reviewed: 'REVIEWED', changed: 'CHANGED SINCE REVIEW' }

export const SCOPES: Record<Skill['scope'], string> = {
  user: 'Your own', project: 'A project’s', plugin: 'From a plugin', synced: 'From your account', managed: 'From your organisation',
}

/** Where a skill comes from. In a project, the folder inside it. */
export function sourceOf({ scope, pluginName, projectDir }: Pick<Skill, 'scope' | 'pluginName' | 'projectDir'>, placeDir?: string): string {
  if (scope === 'plugin') return pluginName ? `plugin ${pluginName}` : 'a plugin'
  if (scope !== 'project') return SCOPES[scope].toLowerCase()
  if (!projectDir || !placeDir || projectDir === placeDir) return ''
  return projectDir.startsWith(placeDir) && /[\\/]/.test(projectDir[placeDir.length]) ? `in ${projectDir.slice(placeDir.length + 1)}` : `from ${projectDir}`
}

/** What each kind of fact means. It says what the skill can do, never that it is bad. */
export const FACTS: Record<PackageFact['kind'], [tag: string, words: string]> = {
  'runs-on-load': ['RUNS ON LOAD', 'runs as soon as the skill loads'],
  hooks: ['HOOK', 'runs by itself while the skill is in use'],
  'allowed-tools': ['TOOLS', 'may be used without asking you'],
  script: ['SCRIPT', 'is a program'],
  binary: ['BINARY', 'isn’t text, so it can’t be read here'],
  'outside-link': ['OUTSIDE', 'is a link that leads out of the skill’s folder'],
  unread: ['NOT READ', 'couldn’t be read here'],
  'hidden-text': ['HIDDEN', 'doesn’t show in a preview'],
  'same-name': ['SAME NAME', 'is also the name of another skill you have'],
  url: ['ADDRESS', 'is mentioned'],
  'package-hook': ['HOOK', 'runs by itself when that happens'],
  'package-monitor': ['AT START', 'runs by itself from the start of each session'],
  'package-mod': ['MOD', 'runs inside the agent itself'],
  'package-mcp': ['SERVER', 'is started or called to give the agent tools'],
  'package-lsp': ['SERVER', 'is started for files of that language'],
  'package-program': ['PROGRAM', 'can be run by the agent by its name'],
  'package-workflow': ['WORKFLOW', 'can be started by the agent'],
}

export const UNREAD: Record<string, string> = {
  binary: 'It isn’t text.', outside: 'It is a link that leads out of the skill’s folder, so Operator doesn’t follow it.',
  'no-access': 'Operator couldn’t open it.', history: 'It is where git keeps its history.', 'too-large': 'It is too large to review here.',
}

/** How many lines of a file show before the person asks for the rest. */
export const LINES_AT_FIRST = 1000
/** The element id of a line in a skill's files. */
export const lineId = (file: number, line: number) => `skill-file-${file}-line-${line}`

/** Why a skill of a collection can't be chosen for a place. */
export const TAKEN: Record<Taken, [tag: string, why: string]> = {
  same: ['INSTALLED', 'It is installed here already.'],
  older: ['ANOTHER VERSION', 'Another version of it is installed here. You can update that one on its own page.'],
  other: ['NAME TAKEN', 'A skill of this name is here that npx skills didn’t install. Operator never replaces one.'],
  tracked: ['NAME TAKEN', 'A skill of this name from another source is here. Operator never replaces one.'],
}

export const NOT_CHECKED: Record<NotChecked, string> = {
  folder: 'It comes from a folder, and only public repositories on GitHub are rated.',
  host: 'Only public repositories on GitHub are rated.',
  'not-confirmed': 'skills.sh couldn’t confirm that the repository is public, so it wasn’t asked.',
  'switched-off': 'A variable on this computer switches the ratings off: DO_NOT_TRACK or DISABLE_TELEMETRY.',
}

export const LEFT_OUT: Record<LeftOut['why'], string> = {
  details: 'its SKILL.md has no name or description at the top', outside: 'it is a link that leads out of the skill', broken: 'it is a link that leads nowhere',
  loop: 'it is a link that leads back to itself', name: 'its folder has a name that the skills tool doesn’t take',
}

/** With `a` or `an` in front. */
export const oneOf = (word: string) => `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`
export const list = (words: string[]) => words.join(', ').replace(/, ([^,]*)$/, ' and $1')
/** The page of a source, if it has one. */
export const pageOf = (source: string) => (/^https:\/\//.test(source) ? source : /^[\w-][\w.-]*\/[\w.-]+$/.test(source) ? `https://github.com/${source}` : undefined)

/** Why Operator doesn't install a package, if it doesn't. */
export const refusalOf = ({ hash, brings }: StagedPackage, agent: string): string => (!hash ? 'It is too large for Operator to compare, so it couldn’t tell whether what is installed is what you read here. It doesn’t install this one.'
  : brings.length ? `It brings others with it that you haven’t read: ${list(brings)}. Operator doesn’t install those, so it doesn’t install this one either. ${agent} itself can.` : '')
