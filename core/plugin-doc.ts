import type { PlatformContribution, PluginManifest, Requirement } from './contract'
import { systemNames } from './support'

/** The parts of a plugin's README.md, in order. */
export const DOCUMENT_HEADINGS = ['What you see', 'How it works', 'Your data', 'If something is wrong'] as const
export const MAX_DOCUMENT = 100 * 1024
export const START = '<!-- facts -->'
export const END = '<!-- /facts -->'
const FACTS_UNDER = 'How it works'

/** Just its lines, without what is between the marks, and with code left blank. */
function prose(text: string): string[] {
  let fence: string | undefined
  const lines = text.replace(new RegExp(`${START}[^]*?${END}`), `${START}\n${END}`).split('\n')
  return lines.map((line) => {
    const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
    if (fence) {
      if (mark?.startsWith(fence) && line.trim() === mark) fence = undefined
      return '(code)'
    }
    if (!mark) return line.replace(/(`+)(?!`).*?[^`]\1(?!`)/g, '(code)')
    fence = mark
    return '(code)'
  })
}

/** The first thing that is wrong with a plugin's document, in words. */
export function documentProblem(source: string, name: string): string | undefined {
  if (new TextEncoder().encode(source).length > MAX_DOCUMENT) return 'is over 100 KB'
  const text = source.replaceAll('\r\n', '\n')
  const lines = prose(text)
  if (lines[0] !== `# ${name}`) return `has to start with "# ${name}"`

  const sections: { heading: string; lines: string[] }[] = [{ heading: name, lines: [] }]
  for (const [index, line] of lines.entries()) {
    if (index === 0) continue
    const heading = /^ {0,3}##? +(.*?)(?: +#+)? *$/.exec(line)?.[1]
      // A line under some text makes that a heading too.
      ?? (/^ {0,3}(=+|-+) *$/.test(line) && lines[index - 1].trim() ? lines[index - 1].trim() : undefined)
    if (heading === undefined) sections.at(-1)!.lines.push(line)
    else sections.push({ heading, lines: [] })
  }
  const [intro, ...rest] = sections
  const paragraphs = intro.lines.join('\n').trim().split(/\n\s*\n/)
  if (paragraphs.length !== 1 || !/^[^\s#>|*+-]/.test(paragraphs[0]) || /^\d+[.)] /.test(paragraphs[0])) return `needs one paragraph between "# ${name}" and "## ${DOCUMENT_HEADINGS[0]}"`

  const order = `The headings are ${DOCUMENT_HEADINGS.map((each) => `"${each}"`).join(', ')}, in that order, and no others at their level`
  for (let at = 0; at < Math.max(rest.length, DOCUMENT_HEADINGS.length); at++) {
    const [found, wanted] = [rest[at]?.heading, DOCUMENT_HEADINGS[at]]
    if (found === wanted) continue
    const missing = wanted && !rest.some(({ heading }) => heading === wanted)
    const known = (DOCUMENT_HEADINGS as readonly string[]).includes(found)
    return `${missing && (found === undefined || known) ? `lacks the heading "${wanted}"` : `has the heading "${found}" where it doesn't belong`}. ${order}`
  }

  for (const part of sections) {
    const words = part.lines.filter((line) => line !== START && line !== END).join('\n')
    if (!words.trim()) return `has nothing under "${part.heading}"`
    if (/<(?!https?:\/\/)[A-Za-z!/?]/.test(words)) return `has HTML, or a mark out of place, under "${part.heading}". Put code between backticks. The marks are ${START} and ${END}, each once and on its own line`
    if (words.includes('![')) return `has a picture under "${part.heading}"`
  }
  const marks = (part: { lines: string[] }) => part.lines.filter((line) => line === START || line === END)
  if (sections.flatMap(marks).join() !== `${START},${END}`) return `needs ${START} and then ${END} once, each on its own line`
  if (!marks(rest.find(({ heading }) => heading === FACTS_UNDER)!).length) return `needs ${START} under "${FACTS_UNDER}"`
}

/** Words from the JSON, which aren't written as Markdown. */
const plain = (text: string) => text.replace(/[\\`*_[\]<>|~&]/g, '\\$&')
const place = (text: string) => (/^(~\/|\/)[^`]*$/.test(text) ? `\`${text}\`` : plain(text))

const block = (command: string) => ['', '  ```', `  ${command}`, '  ```']

const need = ({ title, why, how, command, link, undo, undoCommand, optional }: Requirement) => [
  `- **${plain(title)}**${optional ? ' (optional)' : ''}. ${plain(why)}`,
  '',
  `  ${plain(how)}${link ? ` [More about it](${link})` : ''}`,
  ...(command ? block(command) : []),
  '',
  `  To undo it: ${plain(undo)}`,
  ...(undoCommand ? block(undoCommand) : []),
  '',
]

/** What a plugin's JSON says, for its document. */
function facts({ contributes, access }: PluginManifest): string {
  const platforms = contributes.filter((item) => item.kind === 'platform')
  const label = ({ name, os }: PlatformContribution) => plain(os ? `${name} (${systemNames(os)} only)` : name)
  const needs = (none: string, kinds: Requirement['kind'][]) => {
    const groups = [
      ...contributes.filter((item) => item.kind === 'agent').map((item) => ({ item, title: platforms.length > 1 ? `Everything from ${plain(item.name)}` : plain(item.name) })),
      ...platforms.map((item) => ({ item, title: label(item) })),
    ].flatMap(({ item, title }) => {
      const wanted = (item.requires ?? []).filter(({ kind }) => kinds.includes(kind))
      return wanted.length ? [`For **${title}**:`, '', ...wanted.flatMap(need)] : []
    })
    return groups.length ? groups : [none, '']
  }
  const settings = platforms.flatMap((platform) => (platform.settings ?? []).map(({ label: setting, help = '', default: usual = '' }) =>
    `| ${[setting, platform.name, help, typeof usual === 'boolean' ? (usual ? 'On' : 'Off') : usual].map(plain).join(' | ')} |`))
  const limits = platforms.flatMap((platform) => (platform.limits ?? []).map((limit) => `- ${plain(platform.name)}: ${plain(limit)}`))
  const uses = [
    ...access.reads.map((each) => `- Reads: ${place(each)}`),
    ...access.writes.map((each) => `- Writes: ${place(each)}`),
    ...access.network.map((each) => `- Network: ${place(each)}`),
    ...(access.runs ?? []).map(({ program, use, least }) => `- Runs: \`${program}\`${least ? `, ${least} or later` : ''}. ${plain(use)}`),
    ...(access.env ?? []).map(({ name, use }) => `- Variable: \`${name}\`. ${plain(use)}`),
  ]
  return [
    '### What to install', '', ...needs('Nothing.', ['install']),
    '### Changes to your computer', '', ...needs('None needed.', ['environment', 'system']),
    '### Settings', '', ...(settings.length ? ['They are in Operator, under PLUGINS.', '', '| Setting | For | What it does | Default |', '|---|---|---|---|', ...settings] : ['None.']), '',
    "### What it can't show", '', ...(limits.length ? limits : ['Nothing that we know of.']), '',
    '### What it uses', '', ...(uses.length ? uses : ['Nothing.']),
  ].join('\n')
}

/** The document with the part between its marks written again from the JSON. */
export function withFacts(source: string, manifest: PluginManifest): string {
  const text = source.replaceAll('\r\n', '\n')
  const [start, end] = [text.indexOf(START), text.indexOf(END)]
  if (start < 0 || end < start) return text
  return `${text.slice(0, start + START.length)}\n<!-- Written by \`npm run docs:plugins\` from operator.plugin.json. Change that, not this part. -->\n\n${facts(manifest)}\n\n${text.slice(end)}`
}
