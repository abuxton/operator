// Writes docs/supported-agents.md from the plugins and plugins/support.json. With --check it only says whether it is out of date.
import { globSync, readFileSync, writeFileSync } from 'node:fs'
import { runnerImport } from 'vite'

const FILE = 'docs/supported-agents.md'
const load = async (file) => (await runnerImport(file, { configFile: false, logLevel: 'error' })).module
const { parseManifest } = await load('./core/contract/manifest.ts')
const { parseSupport, supportPage } = await load('./core/support.ts')
const json = (file) => JSON.parse(readFileSync(file, 'utf8'))

// The demo's sessions are invented.
const manifests = globSync('plugins/*/operator.plugin.json').sort().map(json).filter(({ id }) => id !== 'demo').map((raw) => {
  const result = parseManifest(raw)
  if (!result.ok) throw new Error(`${raw.id}: ${result.error}`)
  return result.manifest
})
const wanted = supportPage(parseSupport(json('plugins/support.json')), manifests)

if (!process.argv.includes('--check')) writeFileSync(FILE, wanted)
else {
  let now = ''
  try { now = readFileSync(FILE, 'utf8') } catch { /* It isn't there yet. */ }
  if (now.replaceAll('\r\n', '\n') !== wanted) {
    console.error(`${FILE} is out of date. Run: npm run docs:agents`)
    process.exit(1)
  }
}
