// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import type { SkillFile } from './contract'
import { readFrontmatter } from './skill-folders'

/** In the order they are shown: what can act by itself first. */
export const FACT_KINDS = ['runs-on-load', 'hooks', 'allowed-tools', 'script', 'binary', 'outside-link', 'unread', 'hidden-text', 'same-name', 'url'] as const

/** Something in a skill that is worth reading before it is trusted. None of them says that it is bad, and having none doesn't say that it is safe. */
export interface SkillFact {
  kind: (typeof FACT_KINDS)[number]
  file: string
  line?: number
  /** What was found there: the command, the address, the characters. */
  detail: string
  /** How many more of this kind are in this file, when not all are listed. Only on the last one. */
  more?: number
}

/** A file to review. Its text is null when it isn't text, or `unread` says why not. */
export interface ReviewedFile { name: string; text: string | null; unread?: SkillFile['unread'] }

const MAIN = 'SKILL.md'
/** At most this many of one kind are listed for a file. */
const MOST = 50
const LONGEST = 2000

const SCRIPT = /\.(?:sh|bash|zsh|fish|command|ps1|psm1|bat|cmd|vbs|py|rb|pl|php|lua|js|mjs|cjs|jsx|ts|mts|cts|tsx|go|rs|swift|java|kt|c|cc|cpp|applescript|scpt|r|ipynb)$/i
const PAGE = /\.(?:md|mdx|markdown|html?)$/i

/** Characters that show nothing, or turn text round. Joined emoji need U+200D, so those are left out. */
const HIDDEN = /[^\P{Cc}\t\n\r\f]|(?<!\p{Extended_Pictographic}\uFE0F?|\p{Emoji_Modifier})\u200D|\u200D(?!\p{Extended_Pictographic})|[^\P{Cf}\u200D]|[\u115F\u1160\u2800\u3164\uFFA0]|[\u{E0100}-\u{E01EF}]/gu

const codePoint = (char: string) => `U+${char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`

/** Gives the line of a position. Positions must come in order. */
function lineCounter(text: string): (at: number) => number {
  let line = 1
  let next = text.indexOf('\n')
  return (at) => {
    for (; next >= 0 && next < at; next = text.indexOf('\n', next + 1)) line++
    return line
  }
}

interface Found { at: number; detail: string }

/** Claude Code runs these before it reads the rest. */
function commandsOnLoad(text: string): Found[] {
  const inline = [...text.matchAll(/(?<=^|\s)!`([^`\n]+)`/gm)].map((match) => ({ at: match.index, detail: match[1].trim() }))
  const blocks: Found[] = []
  let start: Found | undefined
  let at = 0
  for (const line of text.split('\n')) {
    if (!start) {
      if (/^\s*```!/.test(line)) start = { at, detail: line.trim().slice(4) }
    } else if (/^\s*```\s*$/.test(line)) {
      blocks.push(start)
      start = undefined
    } else start.detail += `\n${line.trimEnd()}`
    at += line.length + 1
  }
  if (start) blocks.push(start)
  return [...inline, ...blocks.map((block) => ({ ...block, detail: block.detail.trim() }))].sort((a, b) => a.at - b.at)
}

function comments(text: string): Found[] {
  const found: Found[] = []
  for (let at = text.indexOf('<!--'); at >= 0;) {
    const end = text.indexOf('-->', at + 4)
    found.push({ at, detail: text.slice(at + 4, end < 0 ? undefined : end).trim() })
    // One that never ends hides all the rest.
    at = end < 0 ? -1 : text.indexOf('<!--', end + 3)
  }
  return found
}

function hiddenCharacters(text: string): Found[] {
  const lineOf = lineCounter(text)
  const lines = new Map<number, { at: number; points: Set<string> }>()
  for (const { 0: char, index: at } of text.matchAll(HIDDEN)) {
    // A mark that says how the file is written.
    if (at === 0 && char === '\uFEFF') continue
    const line = lineOf(at)
    const known = lines.get(line)
    if (known) known.points.add(codePoint(char))
    else lines.set(line, { at, points: new Set([codePoint(char)]) })
  }
  return [...lines.values()].map(({ at, points }) => ({ at, detail: [...points].join(', ') }))
}

function addresses(text: string): Found[] {
  const seen = new Map<string, number>()
  for (const { 0: match, index: at } of text.matchAll(/https?:\/\/[^\s<>"'`()[\]{}|\\]+/gi)) {
    let end = match.length
    while ('.,;:!?*_~'.includes(match[end - 1])) end--
    const address = match.slice(0, end)
    if (!seen.has(address)) seen.set(address, at)
  }
  return [...seen].map(([detail, at]) => ({ at, detail }))
}

/** What the hooks in a skill's details would do. */
function hookActions(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(hookActions)
  if (!value || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([key, inner]) => (['command', 'url', 'prompt'].includes(key) && typeof inner === 'string' ? [inner] : hookActions(inner)))
}

/** What its details at the top grant it. They are found by their names too, for when the rest can't be made out. */
function granted(text: string): { kind: 'hooks' | 'allowed-tools'; at: number; detail: string }[] {
  const { data, bodyLine } = readFrontmatter(text)
  if (bodyLine === 1) return []
  const top = text.split('\n', bodyLine - 1).join('\n')
  const placeOf = (word: string) => Math.max(0, new RegExp(`^["']?${word}["']?[ \\t]*:`, 'm').exec(top)?.index ?? -1)
  const has = (word: string) => word in data || placeOf(word) > 0
  const tools = data['allowed-tools']
  return [
    ...(has('hooks') ? [...new Set(hookActions(data.hooks))].concat(hookActions(data.hooks).length ? [] : ['']).map((detail) => ({ kind: 'hooks' as const, at: placeOf('hooks'), detail })) : []),
    ...(has('allowed-tools') ? [{ kind: 'allowed-tools' as const, at: placeOf('allowed-tools'), detail: Array.isArray(tools) ? tools.join(', ') : typeof tools === 'string' ? tools : '' }] : []),
  ]
}

/** What is worth reading in a skill, found by fixed rules. `installedNames` are those of other skills. */
export function reviewSkill(files: ReviewedFile[], name: string, installedNames: string[]): SkillFact[] {
  const facts: SkillFact[] = []
  for (const { name: file, text, unread } of files) {
    const add = (kind: SkillFact['kind'], found: Found[]) => {
      const lineOf = lineCounter(text ?? '')
      const listed = found.slice(0, MOST).map(({ at, detail }): SkillFact => ({
        kind, file, ...(text !== null && { line: lineOf(at) }), detail: detail.length > LONGEST ? `${detail.slice(0, LONGEST)}…` : detail,
      }))
      if (found.length > MOST) listed[MOST - 1].more = found.length - MOST
      facts.push(...listed)
    }
    if (SCRIPT.test(file) || text?.startsWith('#!')) facts.push({ kind: 'script', file, detail: file })
    if (unread === 'outside') facts.push({ kind: 'outside-link', file, detail: file })
    else if (unread && unread !== 'binary') facts.push({ kind: 'unread', file, detail: unread })
    else if (text === null) facts.push({ kind: 'binary', file, detail: file })
    if (text === null) continue
    if (file === MAIN) {
      add('runs-on-load', commandsOnLoad(text))
      for (const { kind, ...found } of granted(text)) add(kind, [found])
    }
    add('hidden-text', [...(PAGE.test(file) ? comments(text) : []), ...hiddenCharacters(text)].sort((a, b) => a.at - b.at))
    add('url', addresses(text))
  }
  if (installedNames.some((other) => other.toLowerCase() === name.toLowerCase())) facts.push({ kind: 'same-name', file: MAIN, detail: name })
  return facts.map((fact, n) => ({ fact, n }))
    .sort((a, b) => FACT_KINDS.indexOf(a.fact.kind) - FACT_KINDS.indexOf(b.fact.kind) || a.n - b.n).map(({ fact }) => fact)
}
