import { runTool } from './tools/run'

/** Whether the screen of the person who is at the computer is locked, in what `ioreg` says about its users. */
export function saysLocked(registry: string): boolean {
  const users = registry.match(/\{[^{}]*\}/g) ?? []
  return users.some((user) => /"kCGSSessionOnConsoleKey"\s*=\s*Yes/.test(user) && /"CGSSessionScreenIsLocked"\s*=\s*Yes/.test(user))
}

/**
 * Asks a Mac whether its screen is locked now. Electron's `getSystemIdleState` can't say: it only repeats the
 * notices that came since Operator started. What `ioreg` says about the person isn't kept.
 */
export async function isScreenLocked(): Promise<boolean> {
  if (process.platform !== 'darwin') return false
  const { stdout } = await runTool({ program: '/usr/sbin/ioreg', args: ['-n', 'Root', '-d1'], cwd: '/', timeoutMs: 5000 })
  return saysLocked(stdout)
}
