import { expect, it, vi } from 'vitest'
import { buildApi } from './api'

it('turns each channel into a method that invokes it', async () => {
  const invoke = vi.fn().mockResolvedValue('1.2.3')
  const api = buildApi(invoke)
  await expect(api.app.version()).resolves.toBe('1.2.3')
  await api.app.openExternal('https://github.com')
  expect(invoke.mock.calls).toEqual([['app.version'], ['app.openExternal', 'https://github.com']])
})
