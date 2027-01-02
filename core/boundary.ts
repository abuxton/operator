export interface SourceFile { path: string; text: string }
export interface AgentNameUse { path: string; line: number; name: string }

/** Lower-case words, split on case changes, digits and punctuation: `isAcme2` is `is acme 2`. */
const words = (text: string): string[] =>
  (text.match(/[A-Z]+(?![a-z])|[A-Z]?[a-z]+|\d+/g) ?? []).map((word) => word.toLowerCase())

const hasRun = (haystack: string[], needle: string[]): boolean =>
  needle.length > 0 && haystack.some((_, at) => needle.every((word, i) => haystack[at + i] === word))

/** Finds agent ids used as words. Only plugins may name an agent (design spec, section 4.7). */
export function findAgentNames(files: SourceFile[], agentIds: string[]): AgentNameUse[] {
  const names = agentIds.map((name) => ({ name, parts: words(name) }))
  return files.flatMap(({ path, text }) =>
    text.split('\n').flatMap((content, index) => {
      // A constant such as the circle's number isn't an agent's name.
      const line = words(content.replace(/\bMath\.[A-Z]\w*/g, ''))
      return names
        .filter(({ parts }) => hasRun(line, parts))
        .map(({ name }) => ({ path, line: index + 1, name }))
    }))
}
