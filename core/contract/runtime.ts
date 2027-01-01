import { z } from 'zod'
import { sessionAnnotation, sessionDetail, type SessionAnnotation, type SessionDetail, type SessionRecord } from './session'

const actionResult = z.union([z.object({ ok: z.literal(true) }), z.object({ ok: z.literal(false), error: z.string() })])
export type ActionResult = z.infer<typeof actionResult>

/** What stops a platform, when it is one of these. Each has its own words and next step in the app. */
export const platformProblem = z.enum([
  'not-installed',
  /** It is installed, but has recorded nothing. */
  'no-data',
  /** The reason says what to set. */
  'needs-setup',
  /** Its data has a form this plugin doesn't know. */
  'unreadable',
])
export type PlatformProblem = z.infer<typeof platformProblem>

/** Throw this from `scan` or `annotate` to say what kind of problem it is. The sessions already found stay, marked stale. */
export class PlatformError extends Error {
  constructor(readonly problem: PlatformProblem | undefined, message: string) { super(message) }
}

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
  /** Says how many sessions the platform's latest scan had to skip. Call it on every scan, with 0 when all is well. */
  unreadable(platformId: string, count: number): void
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
  /**
   * While it isn't available, `reason` says why in words and `problem` which kind it is, if it is one of those.
   * Available with a `reason` means that only what it saw earlier shows, and why. Asked again after each scan.
   */
  detect(): Promise<{ available: boolean; reason?: string; problem?: PlatformProblem }>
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
  detect: z.object({ available: z.boolean(), reason: z.string().optional(), problem: platformProblem.optional() }),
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
