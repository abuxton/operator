// Writes docs/configuration.md from the map in core/config.ts. With --check it only says whether it is out of date.
import { readFileSync, writeFileSync } from 'node:fs'
import { runnerImport } from 'vite'

const FILE = 'docs/configuration.md'
const { module } = await runnerImport('./core/config.ts', { configFile: false, logLevel: 'error' })
const wanted = module.configDocs()

if (!process.argv.includes('--check')) writeFileSync(FILE, wanted)
else {
  let now = ''
  try { now = readFileSync(FILE, 'utf8') } catch { /* It isn't there yet. */ }
  if (now.replaceAll('\r\n', '\n') !== wanted) {
    console.error(`${FILE} is out of date. Run: npm run docs:config`)
    process.exit(1)
  }
}
