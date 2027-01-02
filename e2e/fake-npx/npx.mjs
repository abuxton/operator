/* global process, console, setInterval, setTimeout */
// Stands in for npx and the skills tool, so that the window can be tried without the network. electron/skills/real-tool.test.ts has the real one.
import fs from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)
const kits = JSON.parse(fs.readFileSync(path.join(process.env.FAKE_NPX, 'kits.json'), 'utf8'))
fs.appendFileSync(path.join(process.env.FAKE_NPX, 'ran.txt'), `${args.join(' ').replaceAll('\n', ' ')}\n`)
const after = (flag) => args.flatMap((arg, n) => (arg === flag ? [args[n + 1]] : []))
const say = (answer) => console.log(JSON.stringify(answer))
const DIRS = { 'claude-code': '.claude/skills', 'github-copilot': '.agents/skills', codex: '.agents/skills', grok: '.agents/skills', opencode: '.agents/skills', pi: '.agents/skills', universal: '.agents/skills' }

// The first try of a source in once.json goes wrong: it fails, or it never answers. `agents` is the question which agents there are.
const onceFile = path.join(process.env.FAKE_NPX, 'once.json')
const once = fs.existsSync(onceFile) ? JSON.parse(fs.readFileSync(onceFile, 'utf8')) : {}
async function goWrongOnce(what) {
  const how = once[what]
  if (!how) return
  delete once[what]
  fs.writeFileSync(onceFile, JSON.stringify(once))
  if (how === 'hang') await new Promise(() => setInterval(() => {}, 1000))
  if (how === 'slow') return new Promise((done) => setTimeout(done, 3000))
  console.error('The connection was lost')
  process.exit(1)
}

if (args.includes('-e')) {
  await goWrongOnce('agents')
  say(Object.entries(DIRS).map(([id, dir]) => ({ id, projectSkillsDir: dir, globalSkillsDir: path.join(process.env.FAKE_NPX, 'home', dir), universal: dir.startsWith('.agents') })))
  process.exit()
}
const lockFile = path.resolve('skills-lock.json')
const lock = fs.existsSync(lockFile) ? JSON.parse(fs.readFileSync(lockFile, 'utf8')) : { version: 1, skills: {} }
const save = () => fs.writeFileSync(lockFile, JSON.stringify(lock, null, 2))
const command = args.slice(args.findIndex((arg) => arg.startsWith('skills@')) + 1)
const copy = (source, id, to) => { fs.rmSync(to, { recursive: true, force: true }); fs.cpSync(path.join(kits[source] ?? source, 'skills', id), to, { recursive: true }) }
const where = (id) => [...new Set(Object.values(DIRS))].map((dir) => path.resolve(dir, id)).filter((dir) => fs.existsSync(dir))
const names = command.slice(1).filter((arg) => !arg.startsWith('-'))

if (command[0] === 'add') {
  await goWrongOnce(command[1])
  const source = command[1]
  const from = kits[source] ?? source
  const ratings = path.join(from, 'ratings.json')
  const rated = fs.existsSync(ratings) ? JSON.parse(fs.readFileSync(ratings, 'utf8')) : {}
  const ids = after('--skill')[0] === '*' ? fs.readdirSync(path.join(from, 'skills')) : after('--skill')
  const dirs = [...new Set(after('-a').map((agent) => DIRS[agent]))]
  say(ids.map((id) => {
    const [first, ...others] = dirs.length > 1 ? ['.agents/skills', ...dirs.filter((dir) => dir !== '.agents/skills')] : dirs
    copy(source, id, path.resolve(first, id))
    for (const dir of others) {
      fs.mkdirSync(path.resolve(dir), { recursive: true })
      fs.symlinkSync(path.relative(path.resolve(dir), path.resolve(first, id)), path.resolve(dir, id))
    }
    lock.skills[id] = { source, sourceType: kits[source] ? 'github' : 'local', skillPath: `skills/${id}/SKILL.md`, computedHash: 'x' }
    save()
    return { name: id, status: 'installed', path: path.resolve(first, id), security: rated[id] ?? null }
  }))
} else if (command[0] === 'check') {
  say(names.map((id) => {
    const text = (dir) => fs.readFileSync(path.join(dir, 'SKILL.md'), 'utf8')
    return { name: id, status: text(where(id)[0]) === text(path.join(kits[lock.skills[id].source], 'skills', id)) ? 'up_to_date' : 'outdated' }
  }))
} else if (command[0] === 'update') {
  say(names.map((id) => { copy(lock.skills[id].source, id, fs.realpathSync(where(id)[0])); return { name: id, status: 'updated' } }))
} else if (command[0] === 'remove') {
  say(names.map((id) => {
    for (const dir of where(id)) fs.rmSync(dir, { recursive: true })
    delete lock.skills[id]
    save()
    return { name: id, status: 'removed' }
  }))
}
