import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from 'vitest'

const PAGES = ['README.md', 'docs/installing.md', 'docs/reading-the-rain.md', 'CONTRIBUTING.md', 'docs/plugins/guide.md', 'docs/plugins/reference.md', 'examples/plugin-template/README.md']

const withoutCode = (text) => text.replace(/^```[^]*?^```/gm, '')
/** As GitHub names them. */
const anchors = (file) => withoutCode(readFileSync(file, 'utf8')).split('\n').flatMap((line) => /^#{1,6} (.+)$/.exec(line)?.[1] ?? [])
  .map((heading) => heading.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replaceAll(' ', '-'))

// Addresses on the web aren't asked for, so that the tests pass without a network.
test.each(PAGES)('every link in %s leads somewhere', (page) => {
  const links = [...withoutCode(readFileSync(page, 'utf8')).matchAll(/\]\((?!https:)([^)\s]+)\)/g)].map(([, link]) => link)
  const broken = links.filter((link) => {
    const [to, anchor] = link.split('#')
    const file = to ? path.join(path.dirname(page), to) : page
    return !existsSync(file) || (anchor !== undefined && (statSync(file).isDirectory() || !anchors(file).includes(anchor)))
  })
  expect(broken).toEqual([])
})
