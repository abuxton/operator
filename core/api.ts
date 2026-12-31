import type { Settings, SettingsPatch } from './settings'

/** Everything the renderer can ask of the main process, as `window.operator`. */
export interface OperatorApi {
  app: {
    platform(): Promise<string>
    version(): Promise<string>
    /** Opens an https link in the default browser. */
    openExternal(url: string): Promise<void>
  }
  window: {
    minimize(): Promise<void>
    maximize(): Promise<void>
    close(): Promise<void>
  }
  settings: {
    get(): Promise<Settings>
    /** Saves a change and returns the settings as they are now. */
    set(patch: SettingsPatch): Promise<Settings>
  }
}

type Method = (...args: never[]) => Promise<unknown>
type Methods = {
  [N in keyof OperatorApi & string]: {
    [M in keyof OperatorApi[N] & string as `${N}.${M}`]: OperatorApi[N][M] extends Method ? OperatorApi[N][M] : never
  }
}[keyof OperatorApi & string]
type Merge<U> = (U extends unknown ? (value: U) => void : never) extends (value: infer All) => void ? All : never

/** Channel name to method, e.g. `'app.version'`. Derived, so the interface above is the only declaration. */
export type ChannelMap = Merge<Methods>
export type Channel = keyof ChannelMap

// The preload bridge needs the names at runtime. A missing or misspelt one is a type error.
const CHANNELS: Record<Channel, true> = {
  'app.platform': true,
  'app.version': true,
  'app.openExternal': true,
  'window.minimize': true,
  'window.maximize': true,
  'window.close': true,
  'settings.get': true,
  'settings.set': true,
}

export function buildApi(invoke: (channel: string, ...args: unknown[]) => Promise<unknown>): OperatorApi {
  const api: Record<string, Record<string, unknown>> = {}
  for (const channel of Object.keys(CHANNELS)) {
    const [namespace, method] = channel.split('.')
    api[namespace] ??= {}
    api[namespace][method] = (...args: unknown[]) => invoke(channel, ...args)
  }
  return api as unknown as OperatorApi
}
