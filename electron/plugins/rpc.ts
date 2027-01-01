import type { z } from 'zod'
import { firstProblem, PlatformError, reply, type Port } from '../../core/contract'

/** The plugin didn't answer in time, so it is probably stuck. */
export class RpcTimeout extends Error {}

export interface RpcClient {
  call<T>(method: string, args: unknown[], schema: z.ZodType<T>): Promise<T>
  /** Rejects every open call, and any later one, with this reason. */
  close(reason?: string): void
}

interface Open { resolve(value: unknown): void; reject(error: Error): void; timer: ReturnType<typeof setTimeout> }

export function createRpcClient(
  port: Port,
  { timeoutMs }: { timeoutMs: number | ((method: string) => number) },
): RpcClient {
  const open = new Map<number, Open>()
  let lastId = 0
  let closed: string | undefined

  port.onMessage((message) => {
    const parsed = reply.safeParse(message)
    if (!parsed.success) return
    const call = open.get(parsed.data.id)
    if (!call) return
    open.delete(parsed.data.id)
    clearTimeout(call.timer)
    if (parsed.data.ok) call.resolve(parsed.data.value)
    else call.reject(new PlatformError(parsed.data.problem, parsed.data.error))
  })

  return {
    async call(method, args, schema) {
      if (closed !== undefined) throw new Error(closed)
      const id = ++lastId
      const limit = typeof timeoutMs === 'number' ? timeoutMs : timeoutMs(method)
      const value = await new Promise<unknown>((resolve, reject) => {
        const timer = setTimeout(() => {
          open.delete(id)
          reject(new RpcTimeout(`${method} took longer than ${limit / 1000} seconds`))
        }, limit)
        open.set(id, { resolve, reject, timer })
        port.post({ id, method, args })
      })
      const parsed = schema.safeParse(value)
      if (!parsed.success) throw new Error(`${method} gave an unexpected answer: ${firstProblem(parsed.error)}`)
      return parsed.data
    },
    close(reason = 'The plugin was stopped') {
      closed ??= reason
      for (const { reject, timer } of open.values()) {
        clearTimeout(timer)
        reject(new Error(closed))
      }
      open.clear()
    },
  }
}
