import { ipcMain } from 'electron'
import type { z } from 'zod'
import type { Channel, ChannelMap } from '../core/api'

type Args<C extends Channel> = Parameters<ChannelMap[C]>
type Result<C extends Channel> = Awaited<ReturnType<ChannelMap[C]>>

/** Answers one channel. Arguments that don't match the schema are rejected before `fn` runs. */
export function handle<C extends Channel>(
  channel: C,
  schema: z.ZodType<Args<C>>,
  fn: (...args: Args<C>) => Result<C> | Promise<Result<C>>,
): void {
  ipcMain.handle(channel, async (_event, ...args: unknown[]) => {
    const parsed = schema.safeParse(args)
    if (!parsed.success) throw new Error(`Invalid arguments for ${channel}: ${parsed.error.message}`)
    return fn(...parsed.data)
  })
}
