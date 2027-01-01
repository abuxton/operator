import {
  activateArgs, PLATFORM_RESULTS, request,
  type Description, type PluginModule, type PluginRuntime, type Port,
} from '../core/contract'

const PLATFORM_METHODS = Object.keys(PLATFORM_RESULTS)

const mapValues = <T, R>(object: Record<string, T>, fn: (value: T) => R): Record<string, R> =>
  Object.fromEntries(Object.entries(object).map(([key, value]) => [key, fn(value)]))

export const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/** Answers the app's calls with one plugin package's code. */
export function serve(module: PluginModule, port: Port): void {
  let runtime: PluginRuntime | undefined

  async function run(method: string, args: unknown[]): Promise<unknown> {
    if (method === 'activate') {
      const [{ dataDir, settings }] = activateArgs.parse(args)
      runtime = await module.activate({
        dataDir,
        settings: (platformId) => settings[platformId] ?? {},
        log: (level, message) => port.post({ log: { level, message: String(message) } }),
        unreadable: (platformId, count) => port.post({ unreadable: { platformId, count } }),
      })
      return null
    }
    if (!runtime) throw new Error('The plugin has not started')
    if (method === 'describe') {
      const methods = (platform: object) => PLATFORM_METHODS.filter((name) =>
        name !== 'detect' && typeof (platform as Record<string, unknown>)[name] === 'function')
      return {
        agents: mapValues(runtime.agents ?? {}, () => []),
        platforms: mapValues(runtime.platforms, methods),
      } satisfies Description
    }
    if (method === 'dispose') return runtime.dispose?.()

    const [platformId, ...rest] = args
    const platforms = runtime.platforms as Record<string, unknown>
    const platform = Object.hasOwn(platforms, String(platformId))
      ? platforms[String(platformId)] as Record<string, (...args: unknown[]) => unknown>
      : undefined
    if (!platform || !PLATFORM_METHODS.includes(method) || typeof platform[method] !== 'function') {
      throw new Error(`${String(platformId)} has no ${method}`)
    }
    return platform[method](...rest)
  }

  port.onMessage((message) => {
    const parsed = request.safeParse(message)
    if (!parsed.success) return
    const { id, method, args } = parsed.data
    run(method, args)
      .then((value) => port.post({ id, ok: true, value: value ?? null }))
      // Also reached when the value can't be sent, such as one holding a function.
      .catch((error) => port.post({ id, ok: false, error: errorText(error), problem: error instanceof Error && 'problem' in error ? error.problem : undefined }))
  })
}
