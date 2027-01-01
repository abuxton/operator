// Writes the licences of everything that is bundled into THIRD_PARTY_NOTICES.md, below the part written by hand.
// With --check it only says whether the file is out of date.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export const NOTICES = 'THIRD_PARTY_NOTICES.md'
const START = '<!-- Everything below is written by scripts/third-party.mjs. Run: npm run docs:licences -->'

/** The packages that the app needs when it runs, with what those need in turn. Vite may leave some out. */
export const shippedPackages = (lock) => Object.entries(lock.packages)
  .filter(([folder, { dev, devOptional }]) => folder && !dev && !devOptional)
  .map(([folder]) => folder)
  .sort()

const nameOf = (folder) => folder.slice(folder.lastIndexOf('node_modules/') + 'node_modules/'.length)

function licenceOf(folder) {
  const file = readdirSync(folder).find((name) => /^licen[cs]e(\.(md|txt))?$/i.test(name))
  if (!file) throw new Error(`${folder} has no licence file. Find its licence before shipping it.`)
  return readFileSync(path.join(folder, file), 'utf8').replaceAll('\r\n', '\n').trim()
}

export const section = (name, licence) => `### ${name}\n\n\`\`\`\n${licence}\n\`\`\`\n`

/** The bundled modules' packages that the notices don't have. */
export const missingFrom = (notices, modules) => [...new Set(modules.flatMap((id) =>
  [...id.replaceAll('\\', '/').matchAll(/\/node_modules\/((?:@[^/]+\/)?[^/?]+)/g)].slice(-1).map(([, name]) => name)))]
  .filter((name) => !notices.includes(`\n### ${name}\n`))

export function wanted(now, lock, read = licenceOf) {
  const byHand = now.split(START)[0].trimEnd()
  const packages = new Map(shippedPackages(lock).map((folder) => [nameOf(folder), folder]))
  return [
    byHand, '', START, '',
    '## Bundled libraries and fonts', '',
    ...[...packages].map(([name, folder]) => section(name, read(folder))),
    '## Electron', '',
    "Operator runs on Electron. The licences of Chromium and of the other projects inside Electron are in `LICENSES.chromium.html`, which comes with the app.", '',
    section('electron', read('node_modules/electron')),
  ].join('\n')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const now = readFileSync(NOTICES, 'utf8').replaceAll('\r\n', '\n')
  const next = wanted(now, JSON.parse(readFileSync('package-lock.json', 'utf8')))
  if (!process.argv.includes('--check')) writeFileSync(NOTICES, next)
  else if (now !== next) {
    console.error(`${NOTICES} is out of date. Run: npm run docs:licences`)
    process.exit(1)
  }
}
