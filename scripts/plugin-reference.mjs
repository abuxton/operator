// Writes the tables in docs/plugins/reference.md from the schemas in core/contract/. With --check it only says what is wrong.
import { readFileSync, writeFileSync } from 'node:fs'
import { runnerImport } from 'vite'

const FILE = 'docs/plugins/reference.md'
const { module } = await runnerImport('./core/plugin-reference.ts', { configFile: false, logLevel: 'error' })
const stop = (problem) => {
  console.error(problem)
  process.exit(1)
}

const tables = module.pluginTables()
const silent = module.undescribed(tables)
if (silent.length) stop(`These fields in core/contract/ need a .describe('...'):\n${silent.join('\n')}`)

const now = readFileSync(FILE, 'utf8').replaceAll('\r\n', '\n')
let wanted
try { wanted = module.withTables(now, tables) } catch (error) { stop(`${FILE} ${error.message}`) }
if (now !== wanted) {
  if (process.argv.includes('--check')) stop(`${FILE} is out of date. Run: npm run docs:plugins`)
  writeFileSync(FILE, wanted)
}
