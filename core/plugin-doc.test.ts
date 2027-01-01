import { describe, expect, it } from 'vitest'
import { manifest } from './contract/fixtures'
import { documentProblem, withFacts } from './plugin-doc'

const DOCUMENT = `# Acme

What Acme does.

## What you see

Sessions.

## How it works

It reads a file.

<!-- facts -->
<!-- /facts -->

## Your data

It stays here.

## If something is wrong

Look again.
`
const problem = (from: string | RegExp, to: string) => {
  const changed = DOCUMENT.replace(from, () => to)
  expect(changed).not.toBe(DOCUMENT)
  return documentProblem(changed, 'Acme')
}

describe('documentProblem', () => {
  it('accepts a document in the standard form', () => {
    expect(documentProblem(DOCUMENT, 'Acme')).toBeUndefined()
    expect(documentProblem(DOCUMENT.replaceAll('\n', '\r\n'), 'Acme')).toBeUndefined()
    expect(problem('It stays here.', '### Files\n\nIt stays here.\n\n```\n# a comment\n<b>\n```\n\n`<id>` too.')).toBeUndefined()
  })

  it('wants the name, then one paragraph', () => {
    expect(problem('# Acme', '# Other')).toContain('# Acme')
    expect(problem('What Acme does.\n', '')).toContain('one paragraph')
    expect(problem('What Acme does.', 'One.\n\nTwo.')).toContain('one paragraph')
    expect(problem('What Acme does.', '- One')).toContain('one paragraph')
  })

  it('names a heading that is missing, extra or out of place', () => {
    expect(problem('## Your data', '')).toContain('"Your data"')
    expect(problem('## Your data', '## Extra\n\nText.\n\n## Your data')).toContain('"Extra"')
    expect(problem('## Your data', '# Top\n\n## Your data')).toContain('"Top"')
    expect(problem('## What you see', '## How it works')).toContain('"How it works"')
    expect(problem('Look again.', 'Look again.\n\n## More')).toContain('"More"')
    expect(problem('It stays here.', 'Sneaky\n---')).toContain('"Sneaky"')
  })

  it('wants something under each heading', () => {
    expect(problem('It stays here.', '')).toContain('"Your data"')
  })

  it('refuses HTML and pictures', () => {
    for (const bad of ['<b>x</b>', '<img src=x>', '</p>', '<!-- hidden -->', '![a](b.png)', '![a][b]']) expect(problem('It stays here.', `Text ${bad}`), bad).toContain('"Your data"')
    expect(problem('It stays here.', 'See <https://example.com>, or 1 < 2.')).toBeUndefined()
  })

  it('wants the place for the facts once, under How it works', () => {
    expect(problem('<!-- /facts -->\n', '')).toContain('<!-- facts -->')
    expect(problem('It stays here.', 'It stays here.\n\n<!-- facts -->\n<!-- /facts -->')).toContain('<!-- facts -->')
    const moved = DOCUMENT.replace('<!-- facts -->\n<!-- /facts -->\n', '').replace('It stays here.', 'It stays here.\n\n<!-- facts -->\n<!-- /facts -->')
    expect(documentProblem(moved, 'Acme')).toContain('"How it works"')
  })

  it('wants no more than 100 KB', () => {
    expect(problem('It stays here.', 'é'.repeat(51 * 1024))).toContain('100 KB')
  })
})

describe('withFacts', () => {
  const [agent, platform] = manifest().contributes
  const full = manifest({
    contributes: [
      { ...agent, requires: [{ kind: 'install', title: 'Acme 2', why: 'Nothing shows without it.', how: 'Install it.', command: 'curl x | sh', link: 'https://example.com/acme', undo: 'Remove it.', undoCommand: 'rm acme' }] },
      { ...platform, os: ['darwin'], limits: ['No *tokens*.'],
        requires: [{ kind: 'system', title: 'Recording', why: 'For <times>.', how: 'Switch it on.', undo: 'Switch it off.', optional: true }],
        settings: [{ key: 'dir', label: 'Folder', help: 'A|B', type: 'folder' }, { key: 'quiet', label: 'Quiet', type: 'toggle', default: false }] },
    ],
    access: { reads: ['~/.acme', 'The list of programs'], writes: [], network: [], env: [{ name: 'ACME_HOME', use: 'Where its data is.' }] },
  })
  const part = (text: string, heading: string) => text.split(`### ${heading}\n`)[1].split('\n### ')[0]

  it('writes what the JSON says, and leaves the rest alone', () => {
    const text = withFacts(DOCUMENT, full)
    expect(documentProblem(text, 'Acme')).toBeUndefined()
    expect(text.startsWith(DOCUMENT.split('<!-- facts -->')[0])).toBe(true)
    expect(text.endsWith(DOCUMENT.split('<!-- /facts -->')[1])).toBe(true)

    const install = part(text, 'What to install')
    for (const words of ['Acme 2', 'Nothing shows without it.', 'Install it.', '  ```\n  curl x | sh\n  ```', '(https://example.com/acme)', 'Remove it.', '  ```\n  rm acme\n  ```']) expect(install).toContain(words)
    expect(install).not.toContain('Recording')
    const changes = part(text, 'Changes to your computer')
    for (const words of ['Recording', 'optional', 'For \\<times\\>.', 'Acme CLI (macOS only)', 'Switch it off.']) expect(changes).toContain(words)
    expect(part(text, 'Settings')).toContain('| Folder | Acme CLI | A\\|B |  |')
    expect(part(text, 'Settings')).toContain('| Quiet | Acme CLI |  | Off |')
    expect(part(text, "What it can't show")).toContain('No \\*tokens\\*.')
    for (const words of ['`~/.acme`', 'The list of programs', '`ACME_HOME`', 'Where its data is.']) expect(part(text, 'What it uses')).toContain(words)
  })

  it('changes nothing the second time', () => {
    const once = withFacts(DOCUMENT, full)
    expect(withFacts(once, full)).toBe(once)
    expect(withFacts(once.replaceAll('\n', '\r\n'), full)).toBe(once)
  })

  it('says so when there is nothing to say', () => {
    const text = withFacts(DOCUMENT, manifest())
    expect(part(text, 'What to install')).toContain('Nothing.')
    expect(part(text, 'Changes to your computer')).toContain('None needed.')
    expect(part(text, 'Settings')).toContain('None.')
    expect(part(text, 'What it uses')).toContain('Nothing.')
  })
})
