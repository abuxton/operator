import { z } from 'zod'
import { cleanMeta, LIMITS } from './session-meta'

/** Sessions that ran in a folder, or anywhere under it, get these tags. */
export interface AutoTagRule { folder: string; tags: string[] }

/** Where the folders are: how this system writes paths, and what `~` is. */
export interface FolderSystem { platform: string; home: string }

export const autoTagRule: z.ZodType<AutoTagRule> = z.strictObject({
  folder: z.string().regex(/^(~$|~[\\/]|[\\/]|[A-Za-z]:[\\/])/),
  tags: z.array(z.string().regex(/\S/).max(LIMITS.tag)).min(1).max(LIMITS.tags),
}).describe(`a full folder path, or one that starts with ~, and up to ${LIMITS.tags} tags of at most ${LIMITS.tag} characters, `
  + 'such as { "folder": "~/work", "tags": ["client"] }')

const AT_HOME = /^~(?=$|[\\/])/
export const expandHome = (folder: string, home: string): string => folder.replace(AT_HOME, () => home)

/** The names on the way to a folder, written so that two ways to write one folder are the same. */
function partsOf(folder: string, { platform, home }: FolderSystem): string[] {
  const parts: string[] = []
  const text = expandHome(folder, home).normalize('NFC')
  for (const part of (platform === 'linux' ? text : text.toLowerCase()).split(platform === 'win32' ? /[\\/]/ : '/')) {
    if (part === '..') parts.pop()
    else if (part && part !== '.') parts.push(part)
  }
  return parts
}

/** The tags that a session gets from its folder. */
export function autoTagsFor(cwd: string | undefined, rules: AutoTagRule[], system: FolderSystem): string[] {
  if (!cwd || !rules.length) return []
  const at = partsOf(cwd, system)
  const tags = rules.filter(({ folder }) => partsOf(folder, system).every((part, index) => part === at[index])).flatMap((rule) => rule.tags)
  // One rule has few enough, but several may add up to more than a session can have of its own.
  return [...new Map(tags.flatMap((tag) => cleanMeta({ tags: [tag] }).tags!).reverse().map((tag) => [tag.toLowerCase(), tag])).values()].reverse()
}

/** A folder as the person would write it, which also works on another computer. */
export function shortenHome(folder: string, system: FolderSystem): string {
  const home = partsOf('~', system)
  const inside = home.every((part, index) => part === partsOf(folder, system)[index])
  return inside ? `~${folder.slice(system.home.length)}` : folder
}

/** The rules with one more. A folder that has a rule already gets the new tags in it. */
export function withRule(rules: AutoTagRule[], added: AutoTagRule): AutoTagRule[] {
  const before = rules.find(({ folder }) => folder === added.folder)
  const rule = { folder: added.folder, tags: cleanMeta({ tags: [...before?.tags ?? [], ...added.tags] }).tags! }
  return before ? rules.map((each) => (each === before ? rule : each)) : [...rules, rule]
}
