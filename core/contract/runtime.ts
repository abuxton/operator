import { z } from 'zod'
import { sessionAnnotation, sessionDetail, type SessionAnnotation, type SessionDetail, type SessionRecord } from './session'

const actionResult = z.union([z.object({ ok: z.literal(true) }), z.object({ ok: z.literal(false), error: z.string() })])
export type ActionResult = z.infer<typeof actionResult>

/** The default export of a package's entry file. All arguments and results are plain JSON data. */
export interface PluginModule {
  activate(ctx: PluginContext): Promise<PluginRuntime>
}

export type SettingValues = Record<string, string | boolean>

export interface PluginContext {
  /** Private, writable, one per package. */
  dataDir: string
  /** The values at start-up. Saving a platform's settings restarts its package. */
  settings(platformId: string): SettingValues
  log(level: LogLevel, message: string): void
}

export interface PluginRuntime {
  agents?: Record<string, AgentRuntime>
  platforms: Record<string, PlatformRuntime>
  dispose?(): Promise<void>
}

/** Skill methods are added here with the skills work. */
export type AgentRuntime = Record<never, never>

/** Needs `scan` or `annotate`. The other optional methods are capabilities: the UI offers what is present. */
export interface PlatformRuntime {
  detect(): Promise<{ available: boolean; reason?: string }>
  /** For a platform that owns sessions. */
  scan?(): Promise<SessionRecord[]>
  /** For one that knows more about sessions another platform found. */
  annotate?(nativeIds: string[]): Promise<Record<string, SessionAnnotation>>
  detail?(nativeId: string): Promise<SessionDetail | null>
  revealRoots?(nativeId: string): Promise<string[]>
  archive?(nativeId: string): Promise<ActionResult>
  remove?(nativeId: string): Promise<ActionResult>
}

/** What each platform method must answer with. Sessions are checked one by one, by `parseRecords`. */
export const PLATFORM_RESULTS = {
  detect: z.object({ available: z.boolean(), reason: z.string().optional() }),
  scan: z.array(z.unknown()),
  annotate: z.record(z.string(), sessionAnnotation),
  detail: sessionDetail.nullable(),
  revealRoots: z.array(z.string()),
  archive: actionResult,
  remove: actionResult,
} satisfies Record<keyof PlatformRuntime, z.ZodType>

export type PlatformMethod = keyof PlatformRuntime
export type PlatformArgs<M extends PlatformMethod> = Parameters<NonNullable<PlatformRuntime[M]>>
export type PlatformResult<M extends PlatformMethod> = z.infer<(typeof PLATFORM_RESULTS)[M]>

export const logLevel = z.enum(['info', 'warn', 'error'])
export type LogLevel = z.infer<typeof logLevel>
