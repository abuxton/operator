// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
import { readLevelDb } from './leveldb'

const MAX_DEPTH = 200

function localStorageText(value: Buffer): string {
  // Chromium puts 0 before UTF-16 and 1 before Latin-1.
  return value.subarray(1).toString(value[0] === 0 ? 'utf16le' : 'latin1')
}

function collectProjects(value: unknown, out: Map<string, string>, depth = 0): void {
  if (depth > MAX_DEPTH || value === null || typeof value !== 'object') return
  const { kind, key, title } = value as Record<string, unknown>
  if (kind === 'epitaxy-project' && typeof key === 'string' && typeof title === 'string') {
    out.set(key.replace(/^epitaxy-project:/, ''), title)
  }
  for (const child of Object.values(value)) collectProjects(child, out, depth + 1)
}

/** The claude.ai projects in the desktop app's list of recent ones: names by id, from its Local Storage folder. */
export async function readProjects(localStorageDir: string): Promise<Map<string, string>> {
  const projects = new Map<string, string>()
  for (const value of (await readLevelDb(localStorageDir)).values()) {
    const text = localStorageText(value)
    if (!text.includes('epitaxy-project')) continue
    try { collectProjects(JSON.parse(text), projects) } catch { /* not JSON */ }
  }
  return projects
}

const TITLE_MAX = 80
const XML_ENTITIES = { quot: '"', apos: "'", lt: '<', gt: '>', amp: '&' }
const character = (entity: string, code: string) => (Number(code) <= 0x10ffff ? String.fromCodePoint(Number(code)) : entity)
const plain = (text: string) => text
  .replace(/&#(\d+);/g, character)
  .replace(/&(quot|apos|lt|gt|amp);/g, (_, name: keyof typeof XML_ENTITIES) => XML_ENTITIES[name])
  .replace(/\s+/g, ' ').trim()

/** Whether a project wrote this prompt, not a person. */
export const isProjectPrompt = (prompt: string): boolean => /^<(relay|wake)\b/.test(prompt)

/** Project names by id, from the prompts that give one: <project id="chan_…" name="…">. */
export function namesInPrompts(prompts: Iterable<string>): Map<string, string> {
  const names = new Map<string, string>()
  for (const prompt of prompts) {
    const [, id, name] = /<project id="(chan_\w+)"[^>]*? name="([^"]+)"/.exec(prompt) ?? []
    if (id && plain(name)) names.set(id, plain(name))
  }
  return names
}

/**
 * A title for a session that a project started, from its first prompt. That is either
 * <wake …><project id="chan_…"><message from="human">text</message> or
 * <relay …><cited id="cmsg_…" author="user">text</cited>. A message id starts with the 24 characters
 * of its project's id, so either names the project.
 */
export function projectSessionTitle(prompt: string, projects: Map<string, string>): string | undefined {
  if (!isProjectPrompt(prompt)) return undefined
  const channel = /<project id="chan_(\w+)"/.exec(prompt)?.[1] ?? /cmsg_(\w{24})/.exec(prompt)?.[1]
  const project = channel && projects.get(`chan_${channel}`)
  const asked = /<(cited|message)\b[^>]*(?:author="user"|from="human")[^>]*>([\s\S]*?)<\/\1>/.exec(prompt)?.[2]
  let text = asked && plain(asked)
  if (text && text.length > TITLE_MAX) text = `${text.slice(0, TITLE_MAX - 1)}…`
  return [project, text].filter(Boolean).join(': ') || undefined
}
