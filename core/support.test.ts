import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseManifest, type PluginManifest } from './contract'
import { manifest } from './contract/fixtures'
import { finished, matchesName, parseSupport, supportPage, type SupportEntry } from './support'

const entry = (over: Partial<SupportEntry> = {}): SupportEntry => ({ id: 'beta', name: 'Beta', status: 'not-yet', why: 'Nobody has looked.', ...over })
const error = (...list: object[]) => { try { parseSupport(list); return 'accepted' } catch (e) { return (e as Error).message } }

describe('the list', () => {
  it("takes CAN'T only with a reason and the day it was checked", () => {
    expect(error(entry())).toBe('accepted')
    expect(error({ ...entry({ status: 'cannot', checked: '2026-01-01' }), why: undefined })).toContain('why')
    expect(error(entry({ status: 'cannot' }))).toContain('checked')
    expect(error(entry({ status: 'cannot', checked: '2026-01-01' }))).toBe('accepted')
  })

  it('refuses an id used twice, an unknown field and a relative path', () => {
    expect(error(entry(), entry())).toContain('twice')
    expect(error({ ...entry(), reads: 'all' })).toContain('reads')
    expect(error(entry({ looksFor: ['.beta'] }))).toContain('looksFor')
  })

  it('notices an agent or platform that has a plugin by now', () => {
    expect(finished([entry(), entry({ id: 'acme/desktop' })], [manifest()])).toEqual([])
    expect(finished([entry({ id: 'acme/cli' }), entry({ id: 'acme' })], [manifest()])).toEqual(['acme/cli', 'acme'])
  })
})

it('finds a name by its words, in any order, with or without spaces', () => {
  for (const typed of ['acme', 'ACME cli', 'cli ac', 'acmecli', 'acme-cli']) expect(matchesName('Acme CLI', typed), typed).toBe(true)
  for (const typed of ['beta', 'acme desktop']) expect(matchesName('Acme CLI', typed), typed).toBe(false)
})

it('writes the page', () => {
  const [agent, platform] = manifest().contributes
  const page = supportPage([entry({ status: 'cannot', checked: '2026-01-01', why: 'a|b', instead: 'Use Acme.' })], [
    manifest(), manifest({ contributes: [agent, { ...platform, name: 'Acme app', os: ['darwin'], limits: ['No tokens.'] }] }),
  ])
  expect(page).toContain('| [Acme CLI](../plugins/acme/README.md) | WORKS |  |')
  expect(page).toContain('| [Acme app](../plugins/acme/README.md) | LIMITED | macOS only. No tokens. |')
  expect(page).toContain("| Beta | CAN'T | a\\|b Checked on 2026-01-01. | Use Acme. |")
})

it('has no agent in the real list that has a plugin', () => {
  const plugins = path.resolve(import.meta.dirname, '..', 'plugins')
  const manifests = readdirSync(plugins).map((dir) => path.join(plugins, dir, 'operator.plugin.json')).filter((file) => existsSync(file))
    .map((file) => (parseManifest(JSON.parse(readFileSync(file, 'utf8'))) as { manifest: PluginManifest }).manifest)
  expect(finished(parseSupport(JSON.parse(readFileSync(path.join(plugins, 'support.json'), 'utf8'))), manifests)).toEqual([])
})

it('looks for every part of an agent that shares its program with the others', () => {
  const list = parseSupport(JSON.parse(readFileSync(path.resolve(import.meta.dirname, '..', 'plugins', 'support.json'), 'utf8')))
  const agentOf = ({ id }: SupportEntry) => id.split('/')[0]
  const shared = (entry: SupportEntry) => list.filter((other) => agentOf(other) === agentOf(entry) && other.looksFor?.some((place) => place.includes('/bin/')))
  for (const entry of list) if (shared(entry).length) expect(entry.looksFor, entry.id).toBeDefined()
})
