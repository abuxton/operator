import { beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

const registered = vi.hoisted(() => new Map<string, (...args: unknown[]) => unknown>())
vi.mock('electron', () => ({
  ipcMain: { handle: (channel: string, fn: (...args: unknown[]) => unknown) => registered.set(channel, fn) },
}))

const { handle } = await import('./ipc')
const call = (channel: string, ...args: unknown[]) => registered.get(channel)!({}, ...args)

describe('handle', () => {
  beforeEach(() => registered.clear())

  it('passes checked arguments on', async () => {
    const fn = vi.fn()
    handle('app.openExternal', z.tuple([z.string()]), fn)
    await call('app.openExternal', 'https://github.com')
    expect(fn).toHaveBeenCalledWith('https://github.com')
  })

  it('rejects bad arguments without calling fn', async () => {
    const fn = vi.fn()
    handle('app.openExternal', z.tuple([z.string()]), fn)
    await expect(call('app.openExternal', 42)).rejects.toThrow('app.openExternal')
    await expect(call('app.openExternal')).rejects.toThrow()
    await expect(call('app.openExternal', 'a', 'b')).rejects.toThrow()
    expect(fn).not.toHaveBeenCalled()
  })
})
