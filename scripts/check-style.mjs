// Two rules ESLint can't check here, because it reads neither CSS nor text files.
import { globSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const COLOR = /(?<!&)#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|\b(?:rgba?|hsla?|oklch|oklab)\(/gi
const MAX = { columns: 80, rows: 16 }

const lines = (text) => text.replace(/\n$/, '').split('\n')

/** Colours come from `--op-*` variables, so that the person's own colours reach everything. */
export const colorProblems = (text) => lines(text).flatMap((line, i) =>
  [...line.matchAll(COLOR)].map(([found]) => `${i + 1}: ${found} is a fixed colour. Use a --op-* variable.`))

export const artProblems = (text) => [
  ...(lines(text).length > MAX.rows ? [`has more than ${MAX.rows} lines`] : []),
  ...lines(text).flatMap((line, i) => [
    ...([...line].length > MAX.columns ? [`${i + 1}: is wider than ${MAX.columns} columns`] : []),
    ...(/\p{C}/u.test(line) ? [`${i + 1}: has a tab or another unprintable character`] : []),
    ...(/\s$/.test(line) ? [`${i + 1}: ends in a space`] : []),
  ]),
]

const check = (pattern, problems, skip = () => false) => globSync(pattern)
  .filter((file) => !skip(file))
  .flatMap((file) => problems(readFileSync(file, 'utf8')).map((problem) => `${file}:${problem}`))

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const found = [
    ...check('src/**/*.{ts,tsx,css}', colorProblems, (file) => /[\\/]theme[\\/]/.test(file)),
    ...check('src/ascii/art/*.txt', artProblems),
  ]
  for (const problem of found) console.error(problem)
  if (found.length) process.exit(1)
}
