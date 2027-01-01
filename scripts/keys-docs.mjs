// Writes docs/keyboard.md from the list in core/keys.ts. With --check it only says whether it is out of date.
import { readFileSync, writeFileSync } from 'node:fs'
import { runnerImport } from 'vite'

const FILE = 'docs/keyboard.md'
const { module } = await runnerImport('./core/keys.ts', { configFile: false, logLevel: 'error' })
const wanted = module.keysDocs()

if (!process.argv.includes('--check')) writeFileSync(FILE, wanted)
else {
  let now = ''
  try { now = readFileSync(FILE, 'utf8') } catch { /* It isn't there yet. */ }
  if (now.replaceAll('\r\n', '\n') !== wanted) {
    console.error(`${FILE} is out of date. Run: npm run docs:keys`)
    process.exit(1)
  }
}
