import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { parseManifest, type PluginManifest } from '../../core/contract'
import { describeAgentContract, describePlatformContract } from '../../core/contract/testkit'
import demo from '.'
import { COUNT, makeSessions } from './sessions'
import { demoSkills } from './skills'

const NOW = Date.parse('2026-06-15T12:00:00Z')
let dataDir = ''
beforeAll(async () => { dataDir = await mkdtemp(path.join(tmpdir(), 'operator-demo-')) })
afterAll(() => rm(dataDir, { recursive: true, force: true }))
const ctx = (settings = {}) => ({ dataDir, settings: () => settings, log: () => undefined, unreadable: () => {} })

describePlatformContract('demo', async () => {
  const parsed = parseManifest(JSON.parse(await readFile(new URL('operator.plugin.json', import.meta.url), 'utf8')))
  return {
    manifest: (parsed as { manifest: PluginManifest }).manifest,
    module: demo,
    ctx: ctx(),
    expectedIds: Array.from({ length: COUNT }, (_, n) => `demo-${String(n + 1).padStart(2, '0')}`),
  }
})

describeAgentContract('demo', async () => ({
  module: demo, ctx: ctx(), agentId: 'demo', dir: dataDir, projectDirs: [],
  expectedSkills: ['release-notes', 'chart-maker', 'api-style', 'chart-maker'],
}))

it('covers every status, kind, thread kind and way for data to be missing', () => {
  const sessions = makeSessions(NOW)
  expect(makeSessions(NOW)).toEqual(sessions)
  const all = <T>(pick: (session: (typeof sessions)[number]) => T | T[]) => new Set(sessions.flatMap(pick))
  expect(all(({ status }) => status)).toEqual(new Set(['running', 'idle', 'ended', 'unknown']))
  expect(all(({ kind }) => kind)).toEqual(new Set(['coding', 'research', 'review', 'chat']))
  expect(all(({ threads = [] }) => threads.map(({ kind }) => kind))).toEqual(new Set(['tools', 'files', 'subagent', 'skill']))
  expect(all(({ contextMissing }) => contextMissing)).toEqual(new Set([undefined, 'pruned', 'not-recorded']))
  expect(all(({ turn }) => turn)).toEqual(new Set([undefined, 'working', 'waiting', 'ready']))
  expect(all(({ where }) => where)).toEqual(new Set([undefined, 'terminal', 'editor', 'cloud', 'server']))
  for (const field of ['title', 'lastPrompt', 'cwd', 'usage', 'threads'] as const) {
    expect(sessions.some((session) => session[field] === undefined), field).toBe(true)
  }
})

it('removes a session, but not one that is running', async () => {
  const { 'demo/cli': cli } = (await demo.activate(ctx())).platforms
  expect(await cli.remove!('demo-01')).toMatchObject({ ok: false })
  expect(await cli.remove!('demo-03')).toEqual({ ok: true })
  expect(await cli.scan!()).toHaveLength(COUNT - 1)
})

it('lists all its skills to everyone who asks while it still writes them', async () => {
  const dir = path.join(dataDir, 'asked-twice')
  const skills = demoSkills(dir)
  const first = skills.listSkills([])
  while (!await stat(path.join(dir, 'skills')).catch(() => undefined)) await new Promise(setImmediate)
  expect(await skills.listSkills([])).toHaveLength(4)
  expect(await first).toHaveLength(4)
})
