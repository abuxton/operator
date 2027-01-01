// Writes the facts in every plugin's README.md from its operator.plugin.json. With --check it only says what is wrong.
// Every folder in plugins/ has both files, and there are no exceptions. Another folder can be named, for tests.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { runnerImport } from 'vite'

const load = async (file) => (await runnerImport(file, { configFile: false, logLevel: 'error' })).module
const { parseManifest } = await load('./core/contract/manifest.ts')
const { documentProblem, withFacts } = await load('./core/plugin-doc.ts')

const args = process.argv.slice(2)
const checking = args.includes('--check')
const root = args.find((arg) => !arg.startsWith('--')) ?? 'plugins'

/** Where the JSON has a field that the schema dropped, such as a misspelt one. */
function unknownFields(raw, known, at = []) {
  if (raw === null || typeof raw !== 'object') return []
  return Object.keys(raw).flatMap((key) =>
    (known && key in known ? unknownFields(raw[key], known[key], [...at, key]) : [[...at, key].join('.')]))
}

function problemsOf(id) {
  const [json, readme] = ['operator.plugin.json', 'README.md'].map((name) => path.join(root, id, name))
  const missing = [json, readme].filter((file) => !existsSync(file)).map((file) => `${path.basename(file)} is missing`)
  if (missing.length) return missing

  let raw
  try { raw = JSON.parse(readFileSync(json, 'utf8')) } catch (error) { return [`operator.plugin.json is not valid JSON: ${error.message}`] }
  const result = parseManifest(raw)
  if (!result.ok) return [`operator.plugin.json: ${result.error}`]
  const { manifest } = result
  const problems = [
    ...unknownFields(raw, manifest).map((field) => `operator.plugin.json has a field that Operator doesn't know: ${field}`),
    ...(manifest.id === id ? [] : [`operator.plugin.json calls it "${manifest.id}". Its folder needs the same name`]),
    ...manifest.contributes.filter((item) => item.kind === 'platform' && !item.requires)
      .map((item) => `${item.id} has no "requires". If it needs nothing of its own, write an empty list`),
  ]

  const now = readFileSync(readme, 'utf8').replaceAll('\r\n', '\n')
  const wrong = documentProblem(now, manifest.name)
  if (wrong) return [...problems, `README.md ${wrong}`]
  if (problems.length) return problems
  const wanted = withFacts(now, manifest)
  if (now === wanted) return []
  if (checking) return ['README.md is out of date. Run: npm run docs:plugins']
  writeFileSync(readme, wanted)
  return []
}

const problems = readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory())
  .flatMap(({ name }) => problemsOf(name).map((problem) => `${name}: ${problem}`))
if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}
