import {
  activateArgs, AGENT_RESULTS, PLATFORM_RESULTS, request,
  type Description, type PluginModule, type PluginRuntime, type Port,
} from '../core/contract'

const PLATFORM_METHODS = Object.keys(PLATFORM_RESULTS)
const AGENT_METHODS = Object.keys(AGENT_RESULTS)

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
      const having = (names: string[]) => (owner: object) => names.filter((name) =>
        name !== 'detect' && typeof (owner as Record<string, unknown>)[name] === 'function')
      return {
        agents: mapValues(runtime.agents ?? {}, having(AGENT_METHODS)),
        platforms: mapValues(runtime.platforms, having(PLATFORM_METHODS)),
      } satisfies Description
    }
    if (method === 'dispose') return runtime.dispose?.()

    const [id, ...rest] = args
    const owners: Record<string, object> = AGENT_METHODS.includes(method) ? runtime.agents ?? {} : runtime.platforms
    const owner = Object.hasOwn(owners, String(id)) ? owners[String(id)] as Record<string, (...args: unknown[]) => unknown> : undefined
    if (!owner || ![...AGENT_METHODS, ...PLATFORM_METHODS].includes(method) || typeof owner[method] !== 'function') {
      throw new Error(`${String(id)} has no ${method}`)
    }
    return owner[method](...rest)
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
