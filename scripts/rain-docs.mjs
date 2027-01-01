// Writes docs/reading-the-rain.md and a picture of each mark, from the lists that the app's own help shows:
// core/marks.ts, src/rain/icons.ts, src/help/about.ts and the agents' manifests. With --check it only says whether they are out of date.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { runnerImport } from 'vite'

const PAGE = 'docs/reading-the-rain.md'
const MARKS = 'docs/pictures/marks'
const load = async (file) => (await runnerImport(file, { configFile: false, logLevel: 'error' })).module
const [marks, icons, help, { DEFAULT_SETTINGS }] = await Promise.all(
  ['./core/marks.ts', './src/rain/icons.ts', './src/help/about.ts', './core/settings.ts'].map(load))

const agents = readdirSync('plugins', { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && entry.name !== 'demo')
  .flatMap(({ name }) => JSON.parse(readFileSync(`plugins/${name}/operator.plugin.json`, 'utf8')).contributes.filter(({ kind }) => kind === 'agent'))

/** On the app's own background, so that they show on a light page too. */
const svg = (path, { color = DEFAULT_SETTINGS.accent, upsideDown = false } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 36 36" width="36" height="36">
<rect x="-6" y="-6" width="36" height="36" rx="5" fill="${DEFAULT_SETTINGS.background}"/>
<path d="${path}" fill="none" stroke="${color}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"${upsideDown ? ' transform="matrix(1 0 0 -1 0 24)"' : ''}/>
</svg>
`
const files = new Map()
for (const [mark, path] of Object.entries(icons.ICONS)) files.set(`${MARKS}/${mark}.svg`, svg(path))
// The app writes the rabbit as a letter. A picture can't count on having its font.
files.set(`${MARKS}/waiting.svg`, svg('M8 20V4H12.5A4.5 4.5 0 0 1 12.5 13H8M12 13L17.5 20', { color: '#ffffff', upsideDown: true }))
for (const { id, icon } of agents) if (icon) files.set(`${MARKS}/agent-${id}.svg`, svg(icon))

const picture = (name) => `<img src="pictures/marks/${name}.svg" width="28" alt="">`
const more = { waiting: 'A question or a permission. This is the white rabbit', idle: 'Its turn is done' }
const table = (words) => ['| Mark | What it means |', '|---|---|',
  ...Object.entries(words).map(([mark, text]) => `| ${picture(mark)} | ${text}${more[mark] ? `. ${more[mark]}` : ''} |`)].join('\n')
const unknown = { unknown: marks.NOT_KNOWN }

files.set(PAGE, `<!-- Written by \`npm run docs:rain\`. The marks and their words come from the app, and the rest from scripts/rain-docs.mjs. Don't edit it here. -->

# How to read the rain

![The home screen, with invented sessions of four agents](pictures/rain.png)

Each group of five columns is one session. The mark on top of a column says what the column is about. The name under the group is the session's.

Point at a group, or go to it with the arrow keys, and Operator spells it out in words. A click shows the block layout, MONITORS, and a click there opens the session.

## The five columns

They stand in a different order for each session. To have the agent first in all of them, choose AGENT FIRST under SETTINGS, Effects.

### Agent

Each agent has a letter and a colour of its own. You can change the colours, or have icons instead of letters, in SETTINGS.

| Letter | Icon | Agent |
|---|---|---|
${agents.map(({ id, name, sigil, icon }) => `| **${sigil}** | ${icon ? picture(`agent-${id}`) : ''} | ${name} |`).join('\n')}

### Where it runs

${table({ ...marks.PLACES, ...unknown })}

### State

${table({ ...marks.STATES, ...unknown })}

### What it's doing

${table({ ...marks.DOINGS, nothing: marks.NOTHING, ...unknown })}

### Context

How much of the model's context is used. A fuller cup is a fuller context.

${table({ ...marks.FULLNESS, ...unknown })}

"${marks.NOT_KNOWN}" means that the agent doesn't say. Operator never guesses. [Which agents it can watch](supported-agents.md) says what each one leaves out.

## The white rabbit

A white, upside-down R hops down through the columns of a session that can't go on without you, because it asked a question or needs a permission. It doesn't come for a session that has only finished its turn. Press \`r\` to jump to the next one.

## How it falls

| | |
|---|---|
${help.ABOUT.rain.map(([term, text]) => `| **${term}** | ${text} |`).join('\n')}

The falling characters themselves mean nothing. They are there for the look.

## Help inside the app

![The help panel beside the rain](pictures/help.png)

Press \`?\` or \`h\`, or choose HELP in the sidebar. The panel opens beside the screen you are on, so you can try things while you read. It has:

- the keys that work on this screen, and everywhere
- on RAIN, the controls for the layout and your other screens, and all the marks above
- what the screen shows, in plain words

Press \`Esc\` to close it. [Keyboard](keyboard.md) has every key on one page.
`)

const read = (file) => { try { return readFileSync(file, 'utf8').replaceAll('\r\n', '\n') } catch { return undefined } }
const extra = (() => { try { return readdirSync(MARKS).map((name) => `${MARKS}/${name}`).filter((file) => !files.has(file)) } catch { return [] } })()
if (process.argv.includes('--check')) {
  const old = [...[...files].filter(([file, wanted]) => read(file) !== wanted).map(([file]) => file), ...extra]
  if (old.length) {
    console.error(`Out of date: ${old.join(', ')}. Run: npm run docs:rain`)
    process.exit(1)
  }
} else {
  mkdirSync(MARKS, { recursive: true })
  for (const file of extra) rmSync(file)
  for (const [file, wanted] of files) writeFileSync(file, wanted)
}
