import { expect, it } from 'vitest'
import { clientBadges, parseRewindFiles, parseWorkspace, resumeCommand } from './workspace'

it('reads a workspace as text, whatever its values look like', () => {
  expect(parseWorkspace('name: "Fix: it"\nsummary: \ncwd: /a\nrepository: 42\nbranch: true\ncreated_at: 2026-01-01T10:00:00.000Z\nupdated_at: soon'))
    .toEqual({ title: 'Fix: it', cwd: '/a', repository: '42', branch: 'true', createdAt: '2026-01-01T10:00:00.000Z', updatedAt: undefined, clients: [] })
  expect(parseWorkspace('summary: Mine\nname: Its own').title).toBe('Mine')
})

it('gets by without a workspace it can read', () => {
  for (const text of ['', 'a: [', '- list', 'just words']) expect(parseWorkspace(text).clients).toEqual([])
})

it('names the apps a session was used from, and nothing it does not know', () => {
  const { clients } = parseWorkspace('client_name: vscode-agent-host\nlast_client_name: github/cli')
  expect(clientBadges(clients)).toEqual(['VS CODE', 'CLI'])
  expect(clientBadges(['github/cli', 'github/cli', 'something-new'])).toEqual(['CLI'])
})

it('lists the files in a rewind index', () => {
  expect(parseRewindFiles('{"filePathMap":{"a":"/x/a.ts","b":7}}')).toEqual(['/x/a.ts'])
  for (const text of ['{', 'null', '{"filePathMap":3}']) expect(parseRewindFiles(text)).toEqual([])
})

it('gives the command that carries a session on', () => {
  expect(resumeCommand({ id: 'abc' })).toBe('copilot --resume=abc')
  expect(resumeCommand({ id: 'abc', home: "/my 'data'", system: 'linux' })).toBe(`COPILOT_HOME='/my '\\''data'\\''' copilot --resume=abc`)
  expect(resumeCommand({ id: 'abc', home: '/a\nb', system: 'linux' })).toBeUndefined()
  expect(resumeCommand({ id: 'abc', home: 'D:\\data', system: 'win32' })).toBe('copilot --resume=abc')
})
