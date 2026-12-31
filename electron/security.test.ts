import { describe, expect, it } from 'vitest'
import { contentSecurityPolicy, isAllowedExternal, isAllowedNavigation } from './security'

describe('isAllowedExternal', () => {
  it('allows only https', () => {
    expect(isAllowedExternal('https://github.com')).toBe(true)
    for (const url of ['http://a.b', 'file:///etc/passwd', 'javascript:alert(1)', 'not a url']) {
      expect(isAllowedExternal(url), url).toBe(false)
    }
  })
})

describe('isAllowedNavigation', () => {
  it('blocks other sites', () => {
    expect(isAllowedNavigation('https://evil.test')).toBe(false)
    expect(isAllowedNavigation('not a url', 'http://localhost:5173')).toBe(false)
  })

  it('allows only the dev server during development', () => {
    const dev = 'http://localhost:5173'
    expect(isAllowedNavigation('http://localhost:5173/x', dev)).toBe(true)
    expect(isAllowedNavigation('http://localhost:9999', dev)).toBe(false)
    expect(isAllowedNavigation('https://evil.test', dev)).toBe(false)
    expect(isAllowedNavigation('file:///tmp/a.html', dev)).toBe(false)
  })

  it("allows only the app's own page once built", () => {
    const page = 'file:///Applications/Operator/index.html'
    expect(isAllowedNavigation(`${page}#top`, page)).toBe(true)
    expect(isAllowedNavigation('file:///Users/someone/dropped.html', page)).toBe(false)
  })
})

describe('contentSecurityPolicy', () => {
  it('keeps production closed to the network and to inline script', () => {
    const csp = contentSecurityPolicy(false)
    expect(csp).toContain("connect-src 'self';")
    expect(csp).toContain("script-src 'self';")
  })
})
