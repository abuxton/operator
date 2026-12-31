import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { buildOf } from './build-info'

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
