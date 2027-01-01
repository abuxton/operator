import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { parseManifest, parseRecords, type PluginManifest } from '../../core/contract'
import { describeAgentContract, describePlatformContract } from '../../core/contract/testkit'
import template from '.'
import { createCli } from './cli'

const FIXTURES = path.join(import.meta.dirname, '__fixtures__')
const ID = 'fix-the-login'

// The rules for every plugin. `expectedIds` are the sessions in the fixtures.
describePlatformContract('plugin-template', async () => {
  const parsed = parseManifest(JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'operator.plugin.json'), 'utf8')))
  return {
    manifest: (parsed as { manifest: PluginManifest }).manifest,
    module: template,
    ctx: { dataDir: '', settings: () => ({ dataDir: FIXTURES }), log: () => {}, unreadable: () => {} },
    expectedIds: [ID],
  }
})

// Only for an agent with skills.
describeAgentContract('plugin-template', async () => ({
  module: template,
  ctx: { dataDir: '', settings: () => ({ dataDir: FIXTURES }), log: () => {}, unreadable: () => {} },
  agentId: 'plugin-template',
  dir: FIXTURES,
  projectDirs: [path.join(FIXTURES, 'project')],
  expectedSkills: ['tidy-notes', 'house-style'],
}))

// Each test changes its own copy of the fixtures.
let dir: string
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'operator-plugin-template-'))
  fs.cpSync(FIXTURES, dir, { recursive: true })
})
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

const write = (name: string, text: string) => fs.writeFileSync(path.join(dir, 'sessions', name), text)
const cli = (over = {}) => createCli({ dir, log: () => {}, unreadable: () => {}, ...over })

it('describes a session, without the line that is half written', async () => {
  const { records, problems } = parseRecords(await cli().scan())
  expect(problems).toEqual([])
  expect(records).toMatchObject([{
    title: 'Fix the login', cwd: '/home/dev/project', agentVersion: '2.1.0', status: 'unknown',
    createdAt: '2027-01-01T10:00:00.000Z', updatedAt: '2027-01-01T10:05:40.000Z',
    promptCount: 2, lastPrompt: 'Good. Now add a test for it.', models: ['example-large', 'example-small'],
    continueCommand: 'plugin-template --resume fix-the-login',
  }])
  expect(records[0].daily).toMatchObject([{ inputTokens: 2700, outputTokens: 750 }])
})

it('reads a file again once it has changed', async () => {
  const platform = cli()
  await platform.scan()
  fs.appendFileSync(path.join(dir, 'sessions', `${ID}.jsonl`), '\n{"type":"prompt","at":"2027-01-01T11:00:00.000Z","text":"One more."}\n')
  expect(await platform.scan()).toMatchObject([{ promptCount: 3, updatedAt: '2027-01-01T11:00:00.000Z' }])
})

it('counts a file it cannot read, names it in the log, and never logs what is in it', async () => {
  write('broken.jsonl', 'a private question')
  const [log, unreadable] = [vi.fn(), vi.fn()]
  expect(await cli({ log, unreadable }).scan()).toHaveLength(1)
  expect(unreadable).toHaveBeenLastCalledWith(1)
  expect(JSON.stringify(log.mock.calls)).toContain('broken.jsonl')
  expect(JSON.stringify(log.mock.calls)).not.toContain('private')
})

it('says so when it can read none of them', async () => {
  write(`${ID}.jsonl`, '{"form":"new"}')
  await expect(cli().scan()).rejects.toMatchObject({ problem: 'unreadable' })
})

it('takes no file for a session whose name is not safe to paste', async () => {
  fs.copyFileSync(path.join(dir, 'sessions', `${ID}.jsonl`), path.join(dir, 'sessions', '--help.jsonl'))
  expect(await cli().scan()).toHaveLength(1)
  expect(await cli().detail('../../secret')).toBeNull()
})

it('fails in words for the person when its folder cannot be read', async () => {
  fs.rmSync(path.join(dir, 'sessions'), { recursive: true })
  await expect(cli().scan()).rejects.toThrow(/^Operator couldn't read /)
})

it('says what is missing', async () => {
  expect(await cli().detect()).toEqual({ available: true })
  fs.rmSync(path.join(dir, 'sessions'), { recursive: true })
  expect(await cli().detect()).toMatchObject({ available: false, problem: 'no-data' })
  expect(await cli({ dir: path.join(dir, 'nowhere') }).detect()).toMatchObject({ available: false, problem: 'not-installed' })
})
