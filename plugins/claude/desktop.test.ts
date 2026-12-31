import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PluginManifest, SessionRecord } from '../../core/contract'
import { parseManifest } from '../../core/contract'
import { describePlatformContract } from '../../core/contract/testkit'
import { mergeSessions } from '../../core/merge'
import claude from '.'
import { createCli } from './cli'
import { createDesktop } from './desktop'
import { projectList, table } from './lib/desktop/leveldb-fixture'
import { readProjects } from './lib/desktop/projects'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const CHANNEL = `01${'A'.repeat(22)}`
const FROM_PROJECT = `<wake><project id="chan_${CHANNEL}"><message from="human">tile the wall</message></project></wake>`
const fromProject = { remoteControlSpawn: { projectThreadChild: true } }

let root: string
let app: string
let cliDir: string
const setUp = () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'operator-claude-desktop-'))
  app = path.join(root, 'Claude')
  cliDir = path.join(root, 'cli')
  fs.mkdirSync(path.join(app, 'claude-code-sessions', 'account', 'org'), { recursive: true })
  fs.mkdirSync(path.join(app, 'Local Storage', 'leveldb'), { recursive: true })
  fs.mkdirSync(path.join(cliDir, 'projects', 'p'), { recursive: true })
}
const tearDown = () => fs.rmSync(root, { recursive: true, force: true })

const describeSession = (n: number, over: object = {}) => fs.writeFileSync(
  path.join(app, 'claude-code-sessions', 'account', 'org', `local_${n}.json`),
  JSON.stringify({ sessionId: `local_${n}`, cliSessionId: id(n), ...over }))
const nameProjects = (projects: Record<string, string>) =>
  fs.writeFileSync(path.join(app, 'Local Storage', 'leveldb', '000001.ldb'), table([['recents', 1, projectList(projects)]]))
const transcript = (n: number, prompt: string, over: object = {}, ...more: object[]) => fs.writeFileSync(
  path.join(cliDir, 'projects', 'p', `${id(n)}.jsonl`),
  [{ type: 'user', message: { content: prompt }, ...over }, ...more].map((line) => JSON.stringify(line)).join('\n'))

const both = () => {
  const prompts = new Map<string, string>()
  return { cli: createCli({ dir: cliDir, log: () => {}, projectPrompts: prompts }), desktop: createDesktop({ dir: app, projectPrompts: prompts }) }
}
async function merged({ cli, desktop } = both(), on = true) {
  const source = { agent: 'claude', stale: false, methods: [] }
  const records: SessionRecord[] = await cli.scan()
  const byId = on ? await desktop.annotate(records.map(({ nativeId }) => nativeId)) : {}
  return mergeSessions([{ ...source, platform: 'claude/cli', records }], [{ ...source, platform: 'claude/desktop', byId }], new Map())
}

describePlatformContract('claude with the desktop app', async () => {
  setUp()
  transcript(1, 'hello')
  transcript(2, FROM_PROJECT)
  describeSession(1, { title: 'Greeting' })
  describeSession(2, fromProject)
  vi.stubEnv('OPERATOR_CLAUDE_DESKTOP_DIR', app)
  const parsed = parseManifest(JSON.parse(fs.readFileSync(new URL('operator.plugin.json', import.meta.url), 'utf8')))
  return {
    manifest: (parsed as { manifest: PluginManifest }).manifest,
    module: claude,
    ctx: { dataDir: '', settings: () => ({ dataDir: cliDir }), log: () => {} },
    expectedIds: [1, 2].map(id),
  }
})

describe('claude/desktop', () => {
  beforeEach(setUp)
  afterEach(() => { tearDown(); vi.unstubAllEnvs() })

  it('marks the sessions the app knows, and only those', async () => {
    describeSession(1, { title: 'Greeting' })
    describeSession(2, fromProject)
    expect(await both().desktop.annotate([1, 2, 3].map(id))).toEqual({
      [id(1)]: { title: 'Greeting', badges: ['DESKTOP', 'CHAT'] },
      [id(2)]: { badges: ['DESKTOP', 'PROJECT'] },
    })
    // It was not asked about 2.
    expect(Object.keys(await both().desktop.annotate([id(1)]))).toEqual([id(1)])
  })

  it('names a session after its project and request when the app has no title', async () => {
    transcript(1, FROM_PROJECT)
    describeSession(1, { title: 'Local session (from a project)', ...fromProject })
    nameProjects({ [`chan_${CHANNEL}`]: 'Kitchen' })
    expect((await merged()).map(({ displayTitle }) => displayTitle)).toEqual(['Kitchen: tile the wall'])
  })

  it('finds a project name in any prompt that gives it, when the app has forgotten the project', async () => {
    transcript(1, FROM_PROJECT)
    transcript(2, `<wake><project id="chan_${CHANNEL}" name="Kitchen &amp; hall" type="project"><message from="human">paint it</message></project></wake>`)
    for (const n of [1, 2]) describeSession(n, fromProject)
    expect((await merged()).map(({ displayTitle }) => displayTitle).sort()).toEqual(['Kitchen & hall: paint it', 'Kitchen & hall: tile the wall'])
    // The app knows the latest name.
    nameProjects({ [`chan_${CHANNEL}`]: 'Kitchen' })
    expect((await merged()).map(({ displayTitle }) => displayTitle).sort()).toEqual(['Kitchen: paint it', 'Kitchen: tile the wall'])
  })

  it('remembers a project name that drops off the app’s list of recent ones', async () => {
    transcript(1, FROM_PROJECT)
    describeSession(1, fromProject)
    nameProjects({ [`chan_${CHANNEL}`]: 'Kitchen' })
    const platforms = both()
    await merged(platforms)
    nameProjects({ chan_other: 'Garden' })
    expect((await merged(platforms))[0].displayTitle).toBe('Kitchen: tile the wall')
  })

  it('marks and names a session that a project started without the app', async () => {
    transcript(1, FROM_PROJECT, { entrypoint: 'sdk-ts' })
    transcript(2, 'hello', { entrypoint: 'sdk-ts' })
    const found = Object.fromEntries((await merged()).map(({ key, badges, displayTitle }) => [key.slice(-1), [displayTitle, badges]]))
    expect(found).toEqual({ 1: ['tile the wall', ['SDK', 'PROJECT']], 2: ['hello', ['SDK']] })
  })

  it("prefers the transcript's own title, and lists the session once with DESKTOP once", async () => {
    transcript(1, 'hello', { entrypoint: 'claude-desktop' }, { type: 'custom-title', customTitle: 'Mine' })
    describeSession(1, { title: 'Theirs' })
    expect(await merged()).toMatchObject([{ displayTitle: 'Mine', badges: ['DESKTOP', 'CHAT'], platforms: ['claude/cli', 'claude/desktop'] }])
  })

  it('only adds: switched off, the sessions stay as the transcripts have them', async () => {
    transcript(1, 'hello', { entrypoint: 'claude-desktop' })
    transcript(2, 'older')
    for (const n of [1, 2]) describeSession(n, fromProject)
    const badges = async (on: boolean) => Object.fromEntries((await merged(both(), on)).map(({ key, badges }) => [key.slice(-1), badges]))
    expect(await badges(true)).toEqual({ 1: ['DESKTOP', 'PROJECT'], 2: ['DESKTOP', 'PROJECT'] })
    expect(await badges(false)).toEqual({ 1: ['DESKTOP'], 2: [] })
  })

  it('reads the project names again only when they change', async () => {
    transcript(1, FROM_PROJECT)
    describeSession(1, fromProject)
    nameProjects({ [`chan_${CHANNEL}`]: 'Kitchen' })
    const read = vi.fn(readProjects)
    const projectPrompts = new Map([[id(1), FROM_PROJECT]])
    const desktop = createDesktop({ dir: app, projectPrompts, readProjects: read })
    const title = async () => (await desktop.annotate([id(1)]))[id(1)].title
    expect(await title()).toBe('Kitchen: tile the wall')
    await title()
    expect(read).toHaveBeenCalledTimes(1)
    nameProjects({ [`chan_${CHANNEL}`]: 'Bathroom' })
    expect(await title()).toBe('Bathroom: tile the wall')
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('changes nothing in the app’s folder', async () => {
    transcript(1, FROM_PROJECT)
    describeSession(1, fromProject)
    nameProjects({ [`chan_${CHANNEL}`]: 'Kitchen' })
    const contents = () => fs.readdirSync(app, { recursive: true, encoding: 'utf8' }).sort()
      .map((name) => [name, fs.statSync(path.join(app, name)).mtimeMs, fs.statSync(path.join(app, name)).size])
    const before = contents()
    await merged()
    expect(contents()).toEqual(before)
  })

  it('says whether the app is there', async () => {
    expect(await both().desktop.detect()).toEqual({ available: true })
    fs.rmSync(app, { recursive: true })
    expect(await both().desktop.detect()).toEqual({ available: false, reason: "The Claude desktop app isn't installed." })
    expect(await both().desktop.annotate([id(1)])).toEqual({})
    // There, but not to be read as a folder.
    fs.writeFileSync(app, '')
    expect(await both().desktop.detect()).toEqual({ available: false, reason: `Operator can't read the Claude desktop app's data at ${app}` })
  })
})
