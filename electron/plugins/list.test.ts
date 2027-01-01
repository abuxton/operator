import { expect, it } from 'vitest'
import type { PluginStatus } from '../../core/plugins'
import { pluginList } from './list'

const status = (over: Partial<PluginStatus>) => ({ id: 'acme/cli', kind: 'platform', state: 'ready', ...over }) as PluginStatus
const one = (state: PluginStatus['state'], info: { sessions: number; unreadable: number; error?: string }) =>
  pluginList([status({ state })], () => info, []).plugins[0]

it('says why a scan failed, and adds the sessions a plugin skipped to those refused', () => {
  const broken = pluginList([status({ skipped: 1 })], () => ({ sessions: 2, unreadable: 3, error: 'new version', problem: 'unreadable' }), []).plugins[0]
  expect(broken).toMatchObject({ state: 'stale', problem: 'unreadable', unreadable: 4 })
  expect(pluginList([status({ skipped: 1, state: 'disabled' })], () => ({ sessions: 0, unreadable: 0 }), []).plugins[0].unreadable).toBe(0)
})

it('calls a platform whose last scan failed stale, or failed when it has nothing to show', () => {
  expect(one('ready', { sessions: 2, unreadable: 0 })).toMatchObject({ state: 'ready', sessions: 2 })
  expect(one('ready', { sessions: 2, unreadable: 0, error: 'bad disk' })).toMatchObject({ state: 'stale', reason: 'bad disk' })
  expect(one('ready', { sessions: 0, unreadable: 0, error: 'bad disk' })).toMatchObject({ state: 'failed', reason: 'bad disk' })
  expect(one('disabled', { sessions: 0, unreadable: 0, error: 'bad disk' }).state).toBe('disabled')
})
