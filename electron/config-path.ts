import path from 'node:path'

/** The folder with config.json. Tests start the app with a data folder of its own, and must never touch the person's file. */
export function configDir({ platform, env, home, userData, isolated }: {
  platform: NodeJS.Platform
  env: Record<string, string | undefined>
  home: string
  userData: string
  /** Started with `--user-data-dir`. */
  isolated: boolean
}): string {
  const { join, isAbsolute, resolve } = platform === 'win32' ? path.win32 : path.posix
  if (env.OPERATOR_CONFIG_DIR) return resolve(env.OPERATOR_CONFIG_DIR)
  if (isolated) return join(userData, 'config')
  if (platform === 'win32') return join(env.APPDATA || join(home, 'AppData', 'Roaming'), 'Operator')
  // The XDG rules say to ignore a relative path.
  const xdg = env.XDG_CONFIG_HOME
  return join(xdg && isAbsolute(xdg) ? xdg : join(home, '.config'), 'operator')
}
