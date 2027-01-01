import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { buildOf, isFromBrew, packagedBuildOf } from './build-info'

let folder: string
const git = (...args: string[]) => execFileSync('git', ['-C', folder, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args]).toString().trim()

beforeEach(() => { folder = realpathSync(mkdtempSync(path.join(tmpdir(), 'operator-build-'))) })
afterEach(() => { rmSync(folder, { recursive: true, force: true }) })

it('names the branch and commit of a clone', async () => {
  git('init', '-q', '-b', 'feature/one')
  git('commit', '-q', '--allow-empty', '-m', 'First')
  const commit = git('rev-parse', '--short', 'HEAD')
  expect(await buildOf(folder)).toBe(`${commit} feature/one`)
  git('checkout', '-q', '--detach')
  expect(await buildOf(folder)).toBe(commit)
})

it('says nothing without git, or inside another repository', async () => {
  expect(await buildOf(folder)).toBeUndefined()
  git('init', '-q')
  git('commit', '-q', '--allow-empty', '-m', 'First')
  mkdirSync(path.join(folder, 'inside'))
  expect(await buildOf(path.join(folder, 'inside'))).toBeUndefined()
})

it('gives a packaged app its commit, unless it is the release itself', async () => {
  expect(await packagedBuildOf(folder, '1.2.0')).toBeUndefined()
  git('init', '-q', '-b', 'develop')
  git('commit', '-q', '--allow-empty', '-m', 'First')
  git('tag', 'v1.1.0')
  const first = git('rev-parse', '--short', 'HEAD')
  expect(await packagedBuildOf(folder, '1.2.0')).toBe(`${first} develop`)
  // GitHub builds a pull request from a merge of its own, which nobody would recognise.
  expect(await packagedBuildOf(folder, '1.2.0', 'abcdef0123456789')).toBe('abcdef0')

  git('tag', '-a', 'v1.2.0', '-m', 'Release')
  git('checkout', '-q', 'v1.2.0')
  expect(await packagedBuildOf(folder, '1.2.0')).toBeUndefined()
  git('checkout', '-q', 'develop')
  git('commit', '-q', '--allow-empty', '-m', 'Second')
  expect(await packagedBuildOf(folder, '1.2.0')).toBe(`${git('rev-parse', '--short', 'HEAD')} develop`)
})

it("tells an app that Homebrew installed by Homebrew's folder for it", () => {
  mkdirSync(path.join(folder, 'Caskroom', 'another-app'), { recursive: true })
  expect(isFromBrew(['/nowhere', folder])).toBe(false)
  mkdirSync(path.join(folder, 'Caskroom', 'operator'))
  expect(isFromBrew(['/nowhere', folder])).toBe(true)
})
