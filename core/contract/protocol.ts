import { z } from 'zod'
import { logLevel, platformProblem } from './runtime'

/** Either end of the link between the app and a plugin process. */
export interface Port {
  post(message: unknown): void
  onMessage(listener: (message: unknown) => void): void
}

/** Methods: `activate`, `describe`, `dispose`, and each method of an agent or a platform with its id as first argument. */
export const request = z.object({ id: z.number(), method: z.string(), args: z.array(z.unknown()) })
export const activateArgs = z.tuple([z.object({
  dataDir: z.string(),
  settings: z.record(z.string(), z.record(z.string(), z.union([z.string(), z.boolean()]))),
})])

export const reply = z.union([
  z.object({ id: z.number(), ok: z.literal(true), value: z.unknown() }),
  z.object({ id: z.number(), ok: z.literal(false), error: z.string(), problem: platformProblem.optional().catch(undefined) }),
])
export const logMessage = z.object({ log: z.object({ level: logLevel, message: z.string() }) })
export const unreadableMessage = z.object({ unreadable: z.object({ platformId: z.string(), count: z.number().int().nonnegative() }) })

/** The optional methods each agent and platform has. */
export const description = z.object({
  agents: z.record(z.string(), z.array(z.string())),
  platforms: z.record(z.string(), z.array(z.string())),
})

export type Request = z.infer<typeof request>
export type Description = z.infer<typeof description>
