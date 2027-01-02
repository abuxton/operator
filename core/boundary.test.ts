import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { findAgentNames } from './boundary'

const find = (text: string, ...ids: string[]) =>
  findAgentNames([{ path: 'a.ts', text }], ids).map(({ line, name }) => `${line}:${name}`)

describe('findAgentNames', () => {
  it('reports the file, line and name', () => {
    expect(findAgentNames([{ path: 'a.ts', text: "x\nif (a === 'claude')" }], ['claude']))
      .toEqual([{ path: 'a.ts', line: 2, name: 'claude' }])
  })

  it('ignores case and splits joined names', () => {
    expect(find('CLAUDE', 'claude')).toEqual(['1:claude'])
    expect(find('isClaude()', 'claude')).toEqual(['1:claude'])
    expect(find('claude2_dir', 'claude')).toEqual(['1:claude'])
    expect(find('--op-claude-bg', 'claude')).toEqual(['1:claude'])
  })

  it('matches whole words only', () => {
    expect(find('pipe(api)', 'pi')).toEqual([])
  })

  it('knows the number from the agent', () => {
    expect(find('ctx.arc(0, 0, 2, 0, 2 * Math.PI)', 'pi')).toEqual([])
    expect(find("Math.PI + (id === 'pi')", 'pi')).toEqual(['1:pi'])
  })

  it('matches ids made of several words', () => {
    expect(find('const openCode2 = 1', 'open-code2')).toEqual(['1:open-code2'])
    expect(find('open the code', 'open-code2')).toEqual([])
  })
})

describe('the source tree', () => {
  const root = path.resolve(import.meta.dirname, '..')
  const self = path.join('core', 'boundary.test.ts')

  const agentIds = () => {
    const plugins = path.join(root, 'plugins')
    if (!existsSync(plugins)) return []
    return readdirSync(plugins)
      .filter((dir) => dir !== 'demo')
      .map((dir) => path.join(plugins, dir, 'operator.plugin.json'))
      .filter((file) => existsSync(file))
      .flatMap((file) => JSON.parse(readFileSync(file, 'utf8')).contributes)
      .filter((item) => item.kind === 'agent')
      .map((item) => item.id as string)
  }

  const sources = () =>
    ['src', 'core', 'electron', 'plugin-host']
      .filter((dir) => existsSync(path.join(root, dir)))
      .flatMap((dir) =>
        readdirSync(path.join(root, dir), { recursive: true, encoding: 'utf8' }).map((file) => path.join(dir, file)))
      .filter((file) => /\.(ts|tsx|css)$/.test(file) && file !== self)
      .map((file) => ({ path: file, text: readFileSync(path.join(root, file), 'utf8') }))

  it('names no agent outside plugins/', () => {
    const files = sources()
    expect(files.length).toBeGreaterThan(0)
    expect(findAgentNames(files, agentIds())).toEqual([])
  })
})
