import { expect, it, vi } from 'vitest'
import { buildApi } from './api'

it('turns each channel into a method that invokes it', async () => {
  const invoke = vi.fn().mockResolvedValue('1.2.3')
  const api = buildApi(invoke, vi.fn())
  await expect(api.app.version()).resolves.toBe('1.2.3')
  await api.app.openExternal('https://github.com')
  expect(invoke.mock.calls).toEqual([['app.version'], ['app.openExternal', 'https://github.com']])
})

it('passes on only the events it knows', () => {
  const stop = () => undefined
  const subscribe = vi.fn(() => stop)
  const api = buildApi(vi.fn(), subscribe)
  const listener = () => undefined
  expect(api.on('sessions.changed', listener)).toBe(stop)
  expect(subscribe).toHaveBeenCalledWith('sessions.changed', listener)
  expect(() => api.on('settings.get' as never, listener)).toThrow()
})
