import { describe, expect, it } from 'vitest'
import { manifest } from './fixtures'
import { parseManifest } from './manifest'

const error = (over: Record<string, unknown>) => {
  const result = parseManifest(manifest(over))
  return result.ok ? 'accepted' : result.error
}
const agent = { kind: 'agent', id: 'acme', name: 'Acme', sigil: 'A' }
const platform = { kind: 'platform', id: 'acme/cli', agent: 'acme', surface: 'cli', name: 'Acme CLI' }

describe('parseManifest', () => {
  it('accepts a valid manifest', () => {
    expect(parseManifest(manifest())).toEqual({ ok: true, manifest: manifest() })
  })

  it('accepts an agent alone without an entry file', () => {
    expect(error({ main: undefined, contributes: [agent] })).toBe('accepted')
  })

  it('names the field that is wrong', () => {
    expect(error({ contract: 2 })).toMatch(/^contract: /)
    expect(error({ contributes: [] })).toMatch(/^contributes: /)
    expect(error({ contributes: [{ ...agent, sigil: 'AB' }] })).toMatch(/^contributes\.0\.sigil: /)
    expect(error({ contributes: [{ ...agent, sigil: ' ' }] })).toMatch(/^contributes\.0\.sigil: /)
    expect(error({ contributes: [agent, { ...platform, agent: 'other' }] })).toMatch(/^contributes\.1\.agent: /)
    expect(error({ main: undefined })).toMatch(/^main: /)
  })

  it('keeps the entry file inside the package', () => {
    for (const main of ['../x.js', 'lib/../../x.js', '/x.js', 'C:\\x.js', '..\\x.js', '']) {
      expect(error({ main }), main).toMatch(/^main: /)
    }
    expect(error({ main: 'lib/index.js' })).toBe('accepted')
  })

  it('refuses the same id twice in one package', () => {
    expect(error({ contributes: [agent, platform, platform] })).toMatch(/^contributes\.2\.id: /)
  })

  it('describes something that is not a manifest', () => {
    expect(parseManifest(null)).toMatchObject({ ok: false })
  })
})

it('takes the limits of a platform as short sentences', () => {
  const limited = (limits: unknown) => {
    const { contributes, ...rest } = manifest()
    return parseManifest({ ...rest, contributes: [contributes[0], { ...contributes[1], limits }] }).ok
  }
  expect(limited(undefined)).toBe(true)
  expect(limited(["It doesn't record tokens."])).toBe(true)
  expect(limited([''])).toBe(false)
  expect(limited('no tokens')).toBe(false)
})

describe('what a plugin needs', () => {
  const need = { kind: 'install', title: 'Acme 2', why: 'Nothing shows without it.', how: 'Install it.', undo: 'Remove it.' }
  const withNeeds = (requires: unknown, on: 'agent' | 'platform' = 'platform') =>
    error({ contributes: on === 'agent' ? [{ ...agent, requires }, platform] : [agent, { ...platform, requires }] })

  it('can be said for an agent and for a platform, in full or not at all', () => {
    const full = { ...need, command: 'brew install acme | tee log', link: 'https://example.com/acme', undoCommand: 'brew uninstall acme', optional: true }
    for (const requires of [undefined, [], [need], [full]]) {
      expect(withNeeds(requires)).toBe('accepted')
      expect(withNeeds(requires, 'agent')).toBe('accepted')
    }
    expect(withNeeds(Array(9).fill(need))).toMatch(/requires: /)
  })

  it('always says how to undo it', () => {
    expect(withNeeds([{ ...need, undo: undefined }])).toMatch(/^contributes\.1\.requires\.0\.undo: /)
    expect(withNeeds([{ ...need, undo: ' ' }])).toMatch(/requires\.0\.undo: /)
  })

  it('takes a command of one line, and a link that is https', () => {
    for (const command of ['a\nb', 'a\rb', 'a\u001b[0m', '']) {
      expect(withNeeds([{ ...need, command }]), JSON.stringify(command)).toMatch(/requires\.0\.command: /)
      expect(withNeeds([{ ...need, undoCommand: command }]), JSON.stringify(command)).toMatch(/requires\.0\.undoCommand: /)
    }
    for (const link of ['http://example.com', 'javascript:alert(1)', 'example.com']) expect(withNeeds([{ ...need, link }]), link).toMatch(/requires\.0\.link: /)
  })

  it('warns of the password that sudo asks for', () => {
    expect(withNeeds([{ ...need, command: 'sudo acme' }])).toMatch(/requires\.0\.how: .*password/)
    expect(withNeeds([{ ...need, command: 'sudo acme', how: 'It asks for your password.' }])).toBe('accepted')
    expect(withNeeds([{ ...need, undoCommand: 'sudo rm acme' }])).toMatch(/requires\.0\.undo: .*password/)
  })
})

it('names the variables a plugin reads', () => {
  const access = (env: unknown) => error({ access: { reads: [], writes: [], network: [], env } })
  expect(access([{ name: 'ACME_HOME', use: 'Where Acme keeps its data.' }])).toBe('accepted')
  expect(access([{ name: 'ACME HOME', use: 'Where.' }])).toMatch(/^access\.env\.0\.name: /)
  expect(access([{ name: 'ACME_HOME' }])).toMatch(/^access\.env\.0\.use: /)
})

it("takes an agent's name in the skills tool, unless it has no skills", () => {
  const named = (over: object) => error({ main: undefined, contributes: [{ ...agent, ...over }] })
  expect(named({ skillsId: 'acme-cli' })).toBe('accepted')
  expect(named({ skillsId: '--all' })).toMatch(/^contributes\.0\.skillsId: /)
  expect(named({ skillsId: 'acme-cli', noSkills: true })).toMatch(/skillsId: /)
})
