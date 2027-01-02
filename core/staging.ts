import type { SkillFact } from './skill-review'
import { lastWords, plainText, type Security, type SkillSource } from './skills-cli'

/** Why a skill has no ratings, as far as that is known. */
export type NotChecked = 'folder' | 'host' | 'not-confirmed' | 'switched-off'

/** What others said about a skill on skills.sh. `none` means that nothing came back, which says nothing about the skill. */
export interface Ratings {
  state: 'rated' | 'none' | 'not-checked'
  why?: NotChecked
  flagged: boolean
  by: { name: string; result: string; summary?: string; link?: string }[]
}

export interface StagedSkill {
  /** Its folder's name, which the tool takes as its name. */
  id: string
  name: string
  description: string
  files: number
  estimatedTokens: number
  /** Empty when it is too large to compare. */
  hash: string
  facts: SkillFact[]
  ratings: Ratings
  reviewed: boolean
  links: SourceLinks | null
}

/** How long a collection gets to arrive. */
export const STAGE_LIMIT_MS = 2 * 60_000

/** A whole collection, fetched into a folder where no agent looks. */
export interface Staged {
  id: string
  source: SkillSource
  skills: StagedSkill[]
  leftOut: LeftOut[]
}

const SERVICES = [['gen', 'Gen Agent Trust Hub'], ['socket', 'Socket'], ['snyk', 'Snyk']] as const
const isSet = (value: string | undefined) => Boolean(value?.trim()) && !/^(?:0|false)$/i.test(value!.trim())
const isOurs = (link: string | undefined) => link !== undefined && URL.canParse(link) && /^https:\/\/(?:www\.)?skills\.sh\//.test(link)

export function ratingsOf({ security, source, said, env }: { security: Security | null | undefined; source: SkillSource; said: string; env: NodeJS.ProcessEnv }): Ratings {
  if (security) {
    const by = SERVICES.flatMap(([key, name]) => {
      const result = security[key]
      if (!result) return []
      const found = security.findings?.find(({ provider }) => provider.toLowerCase().startsWith(name.split(' ')[0].toLowerCase()))
      // Snyk's begins with the rating once more, such as `Risk: MEDIUM · 1 issue`.
      const again = /^Risk: (\w+)(?: · |$)/.exec(found?.summary ?? '')
      const summary = again && result.toLowerCase().includes(again[1].toLowerCase()) ? found!.summary!.slice(again[0].length) : found?.summary
      return [{ name, result, ...(summary && { summary: lastWords(summary) }), ...(isOurs(found?.reviewUrl) && { link: found!.reviewUrl }) }]
    })
    return { state: 'rated', flagged: security.flagged, by }
  }
  const why: NotChecked | undefined = source.kind === 'folder' ? 'folder' : source.kind === 'git' ? 'host'
    : isSet(env.DO_NOT_TRACK) || isSet(env.DISABLE_TELEMETRY) ? 'switched-off'
      : said.includes('SKILLS_AUDIT_SKIPPED') ? 'not-confirmed' : undefined
  return { state: why ? 'not-checked' : 'none', ...(why && { why }), flagged: false, by: [] }
}

export interface SourceLinks { repository: string; folder?: string }

/** The web pages of a repository and of a skill's folder in it, at the commit that was fetched, or as it is now when the tool doesn't say which. Only for hosts whose addresses are known. */
export function sourceLinks({ kind, source }: SkillSource, commit: string | undefined, skillPath: string | undefined): SourceLinks | null {
  if (kind === 'folder') return null
  const url = new URL(source.startsWith('https:') ? source : `https://github.com/${source}`)
  if (url.protocol !== 'https:' || !['github.com', 'gitlab.com'].includes(url.hostname)) return null
  const gitlab = url.hostname === 'gitlab.com'
  const parts = url.pathname.split('/').filter(Boolean)
  const end = gitlab ? parts.indexOf('-') : 2
  const repository = `${url.origin}/${parts.slice(0, end < 0 ? undefined : end).join('/').replace(/\.git$/, '')}`
  const folders = skillPath?.split('/').slice(0, -1)
  const at = commit && /^[0-9a-f]{3,64}$/.test(commit) ? commit : 'HEAD'
  if (!folders || folders.some((name) => !name || name === '.' || name === '..')) return { repository }
  return { repository, folder: [repository, ...(gitlab ? ['-'] : []), 'tree', at, ...folders.map(encodeURIComponent)].join('/') }
}

/** A file that the tool didn't copy, and so doesn't install either. */
export interface LeftOut { file: string; why: 'details' | 'outside' | 'broken' | 'loop' | 'name' }

const LEFT_OUT: [RegExp, LeftOut['why']][] = [
  [/\[SKILLS_SKILL_SKIPPED\] \S* ?Skipped (.+?) — /, 'details'],
  [/\[SKILLS_SYMLINK_OUTSIDE_SKILL\] [^:]+: (.+)/, 'outside'],
  [/\[SKILLS_BROKEN_SYMLINK\] [^:]+: (.+)/, 'broken'],
  [/\[SKILLS_SYMLINK_[A-Z_]*CYCLE[A-Z_]*\] [^:]+: (.+)/, 'loop'],
]

/** What the tool says it left out. It names files by where it put its own copy. */
export function leftOut(said: string, { kind, source }: SkillSource): LeftOut[] {
  return plainText(said).split('\n').flatMap((line) => LEFT_OUT.flatMap(([form, why]) => {
    const file = lastWords(form.exec(line)?.[1] ?? '')
    if (!file) return []
    const short = kind === 'folder' && file.startsWith(source) ? file.slice(source.length) : file.replace(/^.*?[\\/]skills-[A-Za-z0-9]{6}(?=[\\/])/, '')
    return [{ file: short.replace(/^[\\/]+/, ''), why }]
  }))
}
