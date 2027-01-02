import { expect, test } from 'vitest'
import { runTool } from './tools/run'
import { isScreenLocked, saysLocked } from './screen-lock'

const registry = (...users: string[]) => `+-o Root  <class IORegistryEntry, id 0x100000100, retain 31>
    {
      "IOConsoleUsers" = (${users.join(',')})
      "IOKitBuildVersion" = "Invented"
    }
`
const user = (name: string, atScreen: boolean, locked = false) =>
  `{"kCGSSessionUserNameKey"="${name}","kCGSSessionOnConsoleKey"=${atScreen ? 'Yes' : 'No'},"kCGSSessionUserIDKey"=501${locked ? ',"CGSSessionScreenIsLocked"=Yes' : ''}}`

test('the screen is locked when it is for the person at the computer', () => {
  expect(saysLocked(registry(user('ann', true)))).toBe(false)
  expect(saysLocked(registry(user('ann', true, true)))).toBe(true)
  expect(saysLocked(registry(user('ann', false, true), user('bo', true)))).toBe(false)
  expect(saysLocked(registry())).toBe(false)
  expect(saysLocked('')).toBe(false)
})

test.runIf(process.platform === 'darwin')('a Mac still says who is at it, in the words that are looked for', async () => {
  const { stdout } = await runTool({ program: '/usr/sbin/ioreg', args: ['-n', 'Root', '-d1'], cwd: '/' })
  // Only whether it is there: the rest names the person.
  expect(/"kCGSSessionOnConsoleKey"\s*=\s*(?:Yes|No)/.test(stdout)).toBe(true)
  expect(typeof await isScreenLocked()).toBe('boolean')
})
