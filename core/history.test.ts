import { expect, it } from 'vitest'
import { goneFromDisk, uncheckedCount, type RememberedSession } from './history'

const remembered = (key: string, platform: string): RememberedSession => ({
  key, agent: key.split(':')[0], platforms: [platform], createdAt: '2026-01-01T10:00:00.000Z', updatedAt: '2026-01-01T11:00:00.000Z', seenAt: '2026-01-02T10:00:00.000Z',
})
const lastScanAt = '2026-01-02T10:00:00.000Z'

it('gives what is no longer listed, once its platform has answered', () => {
  const all = [remembered('acme:a', 'acme/cli'), remembered('acme:b', 'acme/cli')]
  const gone = (platforms: Parameters<typeof goneFromDisk>[2]) => goneFromDisk(all, [{ key: 'acme:a' }], platforms).map(({ key }) => key)
  expect(gone([{ id: 'acme/cli', state: 'ready', lastScanAt }])).toEqual(['acme:b'])
  // The agent was removed from this computer, with its sessions.
  expect(gone([{ id: 'acme/cli', state: 'unavailable', problem: 'not-installed' }])).toEqual(['acme:b'])
  // It failed after it had answered.
  expect(gone([{ id: 'acme/cli', state: 'stale', lastScanAt }])).toEqual(['acme:b'])
})

it('leaves out platforms that are off, still starting or not in this copy of Operator', () => {
  const gone = (platforms: Parameters<typeof goneFromDisk>[2]) => goneFromDisk([remembered('acme:b', 'acme/cli')], [], platforms)
  expect(gone([{ id: 'acme/cli', state: 'disabled', lastScanAt }])).toEqual([])
  expect(gone([{ id: 'acme/cli', state: 'starting' }])).toEqual([])
  expect(gone([{ id: 'acme/cli', state: 'ready' }])).toEqual([])
  // Its data may be there, but can't be read.
  expect(gone([{ id: 'acme/cli', state: 'unavailable' }])).toEqual([])
  expect(gone([])).toEqual([])
})

it('counts those it cannot tell about', () => {
  const all = [remembered('acme:a', 'acme/cli'), remembered('acme:b', 'acme/cli'), remembered('other:c', 'other/cli')]
  const count = (platforms: Parameters<typeof goneFromDisk>[2]) => uncheckedCount(all, [{ key: 'acme:a' }], platforms)
  expect(count([{ id: 'acme/cli', state: 'ready', lastScanAt }, { id: 'other/cli', state: 'disabled' }])).toBe(1)
  expect(count([])).toBe(2)
})
