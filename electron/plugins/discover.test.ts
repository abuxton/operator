import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { manifest } from '../../core/contract/fixtures'
import { discover } from './discover'

let root: string
beforeEach(async () => { root = await mkdtemp(path.join(tmpdir(), 'operator-')) })
afterEach(() => rm(root, { recursive: true }))

async function add(folder: string, content: unknown, entry = 'index.js') {
  await mkdir(path.join(root, folder), { recursive: true })
  await writeFile(path.join(root, folder, 'operator.plugin.json'), typeof content === 'string' ? content : JSON.stringify(content))
  if (entry) await writeFile(path.join(root, folder, entry), '')
}
const pkg = (id: string, sigil: string, agent = id) => manifest({
  id,
  contributes: [
    { kind: 'agent', id: agent, name: id, sigil },
    { kind: 'platform', id: `${agent}/cli`, agent, surface: 'cli', name: 'CLI' },
  ],
})
const found = async (...args: Parameters<typeof discover>) => {
  const { packages, refused } = await discover(...args)
  return { ids: packages.map(({ manifest }) => manifest.id), refused: refused.map(({ folder, reason }) => `${folder}: ${reason}`) }
}

it('finds packages, and ignores folders and files that are not packages', async () => {
  await add('a', pkg('aa', 'A'))
  await mkdir(path.join(root, 'assets'))
  await writeFile(path.join(root, 'notes.txt'), '')
  const { packages, refused } = await discover([root, path.join(root, 'missing')])
  expect(packages).toEqual([{ manifest: pkg('aa', 'A'), dir: path.join(root, 'a') }])
  expect(refused).toEqual([])
})

it('refuses the later of two packages that share a sigil, naming both', async () => {
  await add('b', pkg('second', 'A'))
  await add('a', pkg('first', 'A'))
  expect(await found([root])).toEqual({ ids: ['first'], refused: [expect.stringMatching(/^b: .*"A".*second.*first/)] })
})

it('refuses the later of two packages that share a package, agent or platform id', async () => {
  await add('a', pkg('first', 'A'))
  await add('b', pkg('first', 'B', 'other'))
  await add('c', pkg('third', 'C', 'first'))
  const { ids, refused } = await found([root])
  expect(ids).toEqual(['first'])
  expect(refused).toHaveLength(2)
})

it('refuses broken manifests, missing entry files and platforms of unknown agents', async () => {
  await add('a', '{ nope')
  await add('b', pkg('bb', 'BB'))
  await add('c', pkg('cc', 'C'), '')
  await add('d', manifest({ id: 'dd', contributes: [{ kind: 'platform', id: 'ghost/cli', agent: 'ghost', surface: 'cli', name: 'x' }] }))
  const { ids, refused } = await found([root])
  expect(ids).toEqual([])
  expect(refused).toEqual([
    'a: operator.plugin.json is not valid JSON',
    expect.stringMatching(/^b: contributes\.0\.sigil/),
    expect.stringMatching(/^c: .*index\.js/),
    expect.stringMatching(/^d: .*"ghost"/),
  ])
})

it('lets a platform belong to an agent from a later package', async () => {
  await add('a', manifest({ id: 'extra', contributes: [{ kind: 'platform', id: 'main-agent/cloud', agent: 'main-agent', surface: 'cloud', name: 'x' }] }))
  await add('b', pkg('main-agent', 'M'))
  expect((await found([root])).ids).toEqual(['extra', 'main-agent'])
})

it('skips packages it is told to', async () => {
  await add('a', pkg('aa', 'A'))
  await add('b', pkg('bb', 'A'))
  expect(await found([root], ['aa'])).toEqual({ ids: ['bb'], refused: [] })
})
