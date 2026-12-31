import { execFileSync } from 'node:child_process'
import { expect, it } from 'vitest'
import { resumeCommand, startedFrom } from './resume'

const id = '00000000-0000-4000-8000-000000000001'

it("goes to the session's folder first, because Claude Code looks for sessions by folder", () => {
  expect(resumeCommand({ id, cwd: '/home/dev/project' })).toBe(`cd '/home/dev/project' && claude --resume ${id}`)
  expect(resumeCommand({ id, cwd: '' })).toBe(`claude --resume ${id}`)
})

it('names the data folder when it is not the usual one', () => {
  expect(resumeCommand({ id, cwd: '/a', configDir: '/my data' })).toBe(`cd '/a' && CLAUDE_CONFIG_DIR='/my data' claude --resume ${id}`)
})

it.skipIf(process.platform === 'win32')('keeps odd folder names from running anything', () => {
  const cwd = `/tmp/it's $(echo no) \`echo no\`; "x" \\`
  const command = resumeCommand({ id, cwd })!
  const quoted = command.slice('cd '.length, command.indexOf(' && claude'))
  expect(execFileSync('sh', ['-c', `printf %s ${quoted}`], { encoding: 'utf8' })).toBe(cwd)
})

it('gives none for a folder that could not be pasted safely', () => {
  expect(resumeCommand({ id, cwd: '/tmp/a\nb' })).toBeUndefined()
  expect(resumeCommand({ id, cwd: '/tmp/\u001b[201~' })).toBeUndefined()
})

it('leaves the folder out on Windows, where shells disagree on quoting', () => {
  expect(resumeCommand({ id, cwd: 'C:\\code', configDir: 'D:\\data', system: 'win32' })).toBe(`claude --resume ${id}`)
})

it('names where a session was used, and nothing it does not know', () => {
  const names = ['cli', 'claude-desktop', 'claude-vscode', 'sdk-cli', 'sdk-ts', 'remote_projects', 'something-new', '']
  expect(names.map(startedFrom)).toEqual(['CLI', 'DESKTOP', 'VS CODE', 'SDK', 'SDK', 'CLOUD', undefined, undefined])
})
