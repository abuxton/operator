import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import type { Request } from '../../core/contract'
import { createRpcClient, RpcTimeout } from './rpc'

/** A plugin end that answers with whatever `answer` returns. */
function connect(answer: (request: Request) => unknown, timeoutMs: number | ((method: string) => number) = 1000) {
  let deliver: (message: unknown) => void = () => undefined
  const client = createRpcClient({
    post: (message) => {
      const result = answer(message as Request)
      if (result !== undefined) queueMicrotask(() => deliver(result))
    },
    onMessage: (listener) => { deliver = listener },
  }, { timeoutMs })
  return { client, deliver: (message: unknown) => deliver(message) }
}

describe('createRpcClient', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('returns the checked value', async () => {
    const { client } = connect(({ id, args }) => ({ id, ok: true, value: args[0] }))
    expect(await client.call('echo', ['a'], z.string())).toBe('a')
  })

  it('names the method when a reply has the wrong shape', async () => {
    const { client } = connect(({ id }) => ({ id, ok: true, value: 42 }))
    await expect(client.call('detail', [], z.string())).rejects.toThrow(/^detail/)
  })

  it('passes on what a plugin threw, and stays usable', async () => {
    const { client } = connect(({ id, method }) =>
      method === 'bad' ? { id, ok: false, error: 'disk on fire' } : { id, ok: true, value: 1 })
    await expect(client.call('bad', [], z.number())).rejects.toThrow('disk on fire')
    expect(await client.call('good', [], z.number())).toBe(1)
  })

  it('gives up after the limit for that method', async () => {
    const { client } = connect(() => undefined, (method) => (method === 'scan' ? 60_000 : 10_000))
    const slow = vi.fn()
    client.call('scan', [], z.unknown()).catch(slow)
    const quick = expect(client.call('detect', [], z.unknown())).rejects.toThrow(RpcTimeout)
    await vi.advanceTimersByTimeAsync(10_000)
    await quick
    expect(slow).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(50_000)
    expect(slow).toHaveBeenCalledWith(new RpcTimeout('scan took longer than 60 seconds'))
  })

  it('rejects open and later calls once closed', async () => {
    const { client } = connect(() => undefined)
    const open = expect(client.call('scan', [], z.unknown())).rejects.toThrow('it crashed')
    client.close('it crashed')
    await open
    await expect(client.call('scan', [], z.unknown())).rejects.toThrow('it crashed')
  })

  it('ignores messages that are not replies', async () => {
    const { client, deliver } = connect(({ id }) => ({ id, ok: true, value: 1 }))
    for (const junk of [null, 'x', { id: 999, ok: true, value: 1 }, { log: 1 }]) deliver(junk)
    expect(await client.call('good', [], z.number())).toBe(1)
  })
})
