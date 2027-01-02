import { describe, expect, it } from 'vitest'
import { PlatformError, type PluginContext, type PluginModule } from '../core/contract'
import { serve } from './serve'

function host(module: PluginModule) {
  const sent: Record<string, unknown>[] = []
  let deliver: (message: unknown) => void = () => undefined
  let id = 0
  serve(module, { post: (message) => { sent.push(message as never) }, onMessage: (listener) => { deliver = listener } })
  return {
    sent,
    deliver: (message: unknown) => deliver(message),
    async ask(method: string, ...args: unknown[]) {
      const mine = ++id
      deliver({ id: mine, method, args })
      await expect.poll(() => sent.some((message) => message.id === mine)).toBe(true)
      return sent.find((message) => message.id === mine)
    },
  }
}
const start = { dataDir: '/data', settings: { 'acme/cli': { folder: '/x' } } }
const module: PluginModule = {
  activate: async () => ({
    agents: { acme: { listSkills: async (dirs) => dirs.map((dir) => ({ dir })) as never } },
    platforms: {
      'acme/cli': { detect: async () => ({ available: true }), scan: async () => [], remove: async () => { throw new Error('no') } },
      'acme/desktop': { detect: async () => ({ available: true }), annotate: async (ids) => Object.fromEntries(ids.map((x) => [x, {}])) },
    },
  }),
}

describe('serve', () => {
  it('lists the optional methods each plugin has', async () => {
    const { ask } = host(module)
    await ask('activate', start)
    expect(await ask('describe')).toEqual({
      id: 2, ok: true, value: { agents: { acme: ['listSkills'] }, platforms: { 'acme/cli': ['scan', 'remove'], 'acme/desktop': ['annotate'] } },
    })
  })

  it('calls platform methods and reports what they throw', async () => {
    const { ask } = host(module)
    await ask('activate', start)
    expect(await ask('annotate', 'acme/desktop', ['a'])).toMatchObject({ ok: true, value: { a: {} } })
    expect(await ask('remove', 'acme/cli', 'a')).toMatchObject({ ok: false, error: 'no' })
  })

  it('calls the methods of an agent', async () => {
    const { ask } = host(module)
    await ask('activate', start)
    expect(await ask('listSkills', 'acme', ['/repo'])).toMatchObject({ ok: true, value: [{ dir: '/repo' }] })
    expect(await ask('readSkillFile', 'acme', 'a', 'SKILL.md')).toMatchObject({ ok: false, error: 'acme has no readSkillFile' })
    expect(await ask('listSkills', 'acme/cli', [])).toMatchObject({ ok: false })
    expect(await ask('scan', 'acme')).toMatchObject({ ok: false })
  })

  it('refuses calls it does not know', async () => {
    const { ask, deliver, sent } = host(module)
    expect(await ask('scan', 'acme/cli')).toMatchObject({ ok: false })
    await ask('activate', start)
    expect(await ask('scan', 'acme/desktop')).toMatchObject({ ok: false })
    expect(await ask('scan', 'constructor')).toMatchObject({ ok: false })
    expect(await ask('toString', 'acme/cli')).toMatchObject({ ok: false })
    const before = sent.length
    deliver('junk')
    expect(sent).toHaveLength(before)
  })

  it('gives the plugin its data folder, settings and log', async () => {
    let ctx!: PluginContext
    const { ask, sent } = host({ activate: async (given) => { ctx = given; return { platforms: {} } } })
    await ask('activate', start)
    expect([ctx.dataDir, ctx.settings('acme/cli'), ctx.settings('acme/none')]).toEqual(['/data', { folder: '/x' }, {}])
    ctx.log('warn', 'careful')
    expect(sent).toContainEqual({ log: { level: 'warn', message: 'careful' } })
  })
})

it('passes on what kind of problem an error is, and how many sessions were skipped', async () => {
  let ctx!: PluginContext
  const { ask, sent } = host({
    activate: async (given) => {
      ctx = given
      return { platforms: { 'acme/cli': { detect: async () => ({ available: true }), scan: async () => { throw new PlatformError('unreadable', 'A new format') } } } }
    },
  })
  await ask('activate', start)
  expect(await ask('scan', 'acme/cli')).toMatchObject({ ok: false, error: 'A new format', problem: 'unreadable' })
  ctx.unreadable('acme/cli', 2)
  expect(sent).toContainEqual({ unreadable: { platformId: 'acme/cli', count: 2 } })
})
