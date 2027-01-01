import { expect, test } from 'vitest'
import { missingFrom, section, shippedPackages, wanted } from './third-party.mjs'

const lock = { packages: {
  '': {}, 'node_modules/b': {}, 'node_modules/@a/font': {}, 'node_modules/tool': { dev: true }, 'node_modules/maybe': { devOptional: true }, 'node_modules/b/node_modules/c': {},
} }

test('lists what ships, and not the tools', () => {
  expect(shippedPackages(lock)).toEqual(['node_modules/@a/font', 'node_modules/b', 'node_modules/b/node_modules/c'])
})

test('keeps the part written by hand, and writing it again changes nothing', () => {
  const read = (folder) => `Licence of ${folder}`
  const once = wanted('# Notices\n\nBy hand.\n', lock, read)
  expect(once).toMatch(/^# Notices\n\nBy hand\.\n/)
  for (const name of ['@a/font', 'b', 'c', 'electron']) expect(once).toContain(`\n### ${name}\n`)
  expect(once).not.toContain('tool')
  expect(wanted(once, lock, read)).toBe(once)
})

test('notices a bundled package without a licence', () => {
  const notices = `# Notices\n\n${section('react', 'MIT')}`
  expect(missingFrom(notices, ['/x/node_modules/react/index.js', '/x/src/main.tsx', '\0vite/helper'])).toEqual([])
  expect(missingFrom(notices, ['/x/node_modules/react-dom/a.js', 'C:\\x\\node_modules\\react\\node_modules\\@a\\b\\c.css?inline', '/x/node_modules/react-dom/b.js']))
    .toEqual(['react-dom', '@a/b'])
})
