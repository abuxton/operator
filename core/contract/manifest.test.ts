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
