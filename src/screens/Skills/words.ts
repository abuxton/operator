import type { SkillFact } from '../../../core/skill-review'
import type { ReviewState, Skill } from '../../../core/skills'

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
export const FACTS: Record<SkillFact['kind'], [tag: string, words: string]> = {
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
}

export const UNREAD: Record<string, string> = {
  binary: 'It isn’t text.', outside: 'It is a link that leads out of the skill’s folder, so Operator doesn’t follow it.',
  'no-access': 'Operator couldn’t open it.', history: 'It is where git keeps its history.', 'too-large': 'It is too large to review here.',
}

/** How many lines of a file show before the person asks for the rest. */
export const LINES_AT_FIRST = 1000
/** The element id of a line in a skill's files. */
export const lineId = (file: number, line: number) => `skill-file-${file}-line-${line}`
