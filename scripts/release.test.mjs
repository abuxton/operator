import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { checkTag, fillDraft } from './release.mjs'

let folder
beforeEach(() => { folder = mkdtempSync(path.join(tmpdir(), 'operator-release-')) })
afterEach(() => rmSync(folder, { recursive: true, force: true }))

describe('checking a tag', () => {
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Dev', '-c', 'user.email=dev@example.com', ...args], { cwd: folder, stdio: 'pipe' })
  /** A clone as the workflow has it: one commit with this version, and GitHub's branches that hold it. */
  function clone(version, ...branches) {
    writeFileSync(path.join(folder, 'package.json'), JSON.stringify({ version }))
    git('init', '--quiet')
    git('add', '.')
    git('commit', '--quiet', '-m', 'One')
    for (const branch of branches) git('update-ref', `refs/remotes/origin/${branch}`, 'HEAD')
  }

  test.each([
    ['v0.2.0', '0.2.0', 'main'],
    ['v0.2.0-rc.1', '0.2.0-rc.1', 'release/0.2.0'],
    ['v0.2.1-rc.1', '0.2.1-rc.1', 'hotfix/lost-notes'],
  ])('accepts %s on its branch', (tag, version, branch) => {
    clone(version, branch)
    expect(() => checkTag(tag, folder)).not.toThrow()
  })

  test('accepts a tag that its branch has moved on from', () => {
    clone('0.2.0', 'main')
    git('commit', '--quiet', '--allow-empty', '-m', 'Two')
    git('update-ref', 'refs/remotes/origin/main', 'HEAD')
    git('checkout', '--quiet', 'HEAD~1')
    expect(() => checkTag('v0.2.0', folder)).not.toThrow()
  })

  test.each([
    ['v0.2.0', '0.1.0', 'main', 'package.json says 0.1.0'],
    ['v0.2.0', '0.2.0', 'release/0.2.0', "isn't on main"],
    ['v0.2.0-rc.1', '0.2.0-rc.1', 'develop', "isn't on release/0.2.0"],
    ['v0.2.0-rc.1', '0.2.0-rc.1', 'release/0.3.0', "isn't on release/0.2.0"],
    ['v0.2', '0.2', 'main', "isn't a version"],
    ['v0.2.0-beta', '0.2.0-beta', 'main', "isn't a version"],
    ['v0.2.0-rc.1; ls', '0.2.0-rc.1; ls', 'main', "isn't a version"],
  ])('stops %s with %s on %s', (tag, version, branch, problem) => {
    clone(version, branch)
    expect(() => checkTag(tag, folder)).toThrow(problem)
  })
})

describe('filling the draft', () => {
  /** Stands in for GitHub's command, and remembers what was asked of it. */
  function github(releases) {
    const calls = []
    const gh = (...args) => {
      calls.push(args)
      return args[0] === 'api' ? JSON.stringify([releases]) : ''
    }
    return { gh, changes: () => calls.filter(([command]) => command !== 'api') }
  }
  const release = (tag_name, more = {}) => ({ tag_name, draft: false, prerelease: false, ...more })
  function installer(version) {
    const file = path.join(folder, version, `Operator-Mac-${version}-arm64.dmg`)
    mkdirSync(path.dirname(file))
    writeFileSync(file, '')
    return file
  }

  test('makes a draft with the installer, and notes since the last release', () => {
    const file = installer('0.2.0')
    const { gh, changes } = github([release('v0.2.0-rc.1', { draft: true, prerelease: true }), release('v0.1.1-rc.1', { prerelease: true }), release('v0.1.0')])
    fillDraft('v0.2.0', folder, gh)
    expect(changes()).toEqual([['release', 'create', 'v0.2.0', file, '--draft', '--verify-tag', '--title', 'Operator 0.2.0', '--generate-notes', '--notes-start-tag', 'v0.1.0']])
  })

  test('marks a candidate as a pre-release', () => {
    installer('0.1.0-rc.1')
    const { gh, changes } = github([])
    fillDraft('v0.1.0-rc.1', folder, gh)
    expect(changes()).toHaveLength(1)
    expect(changes()[0]).toContain('--prerelease')
    expect(changes()[0]).not.toContain('--notes-start-tag')
  })

  test('a second run only replaces the installer, and keeps the notes', () => {
    const file = installer('0.2.0')
    const { gh, changes } = github([release('v0.2.0', { draft: true })])
    fillDraft('v0.2.0', folder, gh)
    expect(changes()).toEqual([['release', 'upload', 'v0.2.0', file, '--clobber']])
  })

  test.each([
    ['is already published', [release('v0.2.0')]],
    ['has 2 drafts', [release('v0.2.0', { draft: true }), release('v0.2.0', { draft: true })]],
  ])('changes nothing when the version %s', (problem, releases) => {
    installer('0.2.0')
    const { gh, changes } = github(releases)
    expect(() => fillDraft('v0.2.0', folder, gh)).toThrow(problem)
    expect(changes()).toEqual([])
  })

  test('changes nothing when the installer is for another version', () => {
    installer('0.1.0')
    const { gh, changes } = github([])
    expect(() => fillDraft('v0.2.0', folder, gh)).toThrow('Operator-Mac-0.2.0-arm64.dmg')
    expect(changes()).toEqual([])
  })
})
