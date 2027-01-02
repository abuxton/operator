import { expect, it } from 'vitest'
import { sourceOf } from './words'

it('says where a skill comes from', () => {
  expect(sourceOf({ scope: 'user' })).toBe('your own')
  expect(sourceOf({ scope: 'plugin', pluginName: 'harbour' })).toBe('plugin harbour')
  expect(sourceOf({ scope: 'plugin' })).toBe('a plugin')
})

it('names the folder only when it isn\'t the project itself', () => {
  const from = (projectDir: string) => sourceOf({ scope: 'project', projectDir }, '/work/shop')
  expect(from('/work/shop')).toBe('')
  expect(from('/work/shop/web')).toBe('in web')
  expect(from('/work')).toBe('from /work')
  expect(from('/work/shop-old')).toBe('from /work/shop-old')
})
