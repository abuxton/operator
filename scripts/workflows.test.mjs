import { readdirSync, readFileSync } from 'node:fs'
import yaml from 'js-yaml'
import { expect, test } from 'vitest'

const FOLDER = '.github/workflows'
const files = readdirSync(FOLDER)
const text = (file) => readFileSync(`${FOLDER}/${file}`, 'utf8')

test.each(files)('%s names every action by its commit, with the version beside it', (file) => {
  const uses = [...text(file).matchAll(/^.*\buses:\s*(.+)$/gm)].map(([, action]) => action).filter((action) => !action.startsWith('./'))
  expect(uses.filter((action) => !/^[\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/.test(action))).toEqual([])
})

test.each(files)('%s runs no install scripts of packages', (file) => {
  const installs = text(file).split('\n').filter((line) => /\bnpm (ci|i|install)\b/.test(line))
  expect(installs.filter((line) => !line.includes('--ignore-scripts'))).toEqual([])
})

test('only the job that fills the draft may write, and it installs nothing', () => {
  const writes = (permissions) => Object.values(permissions ?? {}).includes('write')
  for (const file of files) {
    const { permissions, jobs } = yaml.load(text(file))
    expect(permissions).toEqual({ contents: 'read' })
    expect(Object.keys(jobs).filter((id) => writes(jobs[id].permissions))).toEqual(file === 'release.yml' ? ['draft'] : [])
  }
  expect(JSON.stringify(yaml.load(text('release.yml')).jobs.draft)).not.toMatch(/\bnp[mx] /)
})

test('a release starts from a version tag only, and after every check', () => {
  const { on, jobs } = yaml.load(text('release.yml'))
  expect(on).toEqual({ push: { tags: ['v*'] } })
  expect(jobs.checks).toMatchObject({ needs: 'tag', uses: './.github/workflows/ci.yml' })
  expect(jobs.draft.needs).toBe('checks')
})
