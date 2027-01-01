import { execFileSync } from 'node:child_process'
import { expect, it } from 'vitest'
import { resumeCommand, startedFrom } from './resume'

// Windows has its own test below.
const command = (options: { cwd: string; configDir?: string }) => resumeCommand({ id, system: 'linux', ...options })

const id = '00000000-0000-4000-8000-000000000001'

it("goes to the session's folder first, because Claude Code looks for sessions by folder", () => {
  expect(command({ cwd: '/home/dev/project' })).toBe(`cd '/home/dev/project' && claude --resume ${id}`)
  expect(command({ cwd: '' })).toBe(`claude --resume ${id}`)
})

it('names the data folder when it is not the usual one', () => {
  expect(command({ cwd: '/a', configDir: '/my data' })).toBe(`cd '/a' && CLAUDE_CONFIG_DIR='/my data' claude --resume ${id}`)
})

it.skipIf(process.platform === 'win32')('keeps odd folder names from running anything', () => {
  const cwd = `/tmp/it's $(echo no) \`echo no\`; "x" \\`
  const text = command({ cwd })!
  const quoted = text.slice('cd '.length, text.indexOf(' && claude'))
  expect(execFileSync('sh', ['-c', `printf %s ${quoted}`], { encoding: 'utf8' })).toBe(cwd)
})

it('gives none for a folder that could not be pasted safely', () => {
  expect(command({ cwd: '/tmp/a\nb' })).toBeUndefined()
  expect(command({ cwd: '/tmp/\u001b[201~' })).toBeUndefined()
})

it('leaves the folder out on Windows, where shells disagree on quoting', () => {
  expect(resumeCommand({ id, cwd: 'C:\\code', configDir: 'D:\\data', system: 'win32' })).toBe(`claude --resume ${id}`)
})

it('names where a session was used, and nothing it does not know', () => {
  const names = ['cli', 'claude-desktop', 'claude-vscode', 'sdk-cli', 'sdk-ts', 'remote_projects', 'something-new', '']
  expect(names.map(startedFrom)).toEqual(['CLI', 'DESKTOP', 'VS CODE', 'SDK', 'SDK', 'CLOUD', undefined, undefined])
})
