import { describe, expect, it } from 'vitest'
import { autoTagsFor, expandHome, shortenHome, withRule, type AutoTagRule } from './auto-tags'

const linux = { platform: 'linux', home: '/home/dev' }
const mac = { platform: 'darwin', home: '/Users/dev' }
const windows = { platform: 'win32', home: 'C:\\Users\\dev' }
const rule = (folder: string, ...tags: string[]): AutoTagRule => ({ folder, tags })

describe('autoTagsFor', () => {
  it.each<[string, string | undefined, AutoTagRule[], typeof linux, string[]]>([
    ['the folder itself', '/work/app', [rule('/work/app', 'a')], linux, ['a']],
    ['a folder inside it', '/work/app/src', [rule('/work/app', 'a')], linux, ['a']],
    ['not one whose name starts the same', '/work/apples', [rule('/work/app', 'a')], linux, []],
    ['not the folder above', '/work', [rule('/work/app', 'a')], linux, []],
    ['a slash at the end of the rule', '/work/app', [rule('/work/app/', 'a')], linux, ['a']],
    ['a slash at the end of the session folder', '/work/app/', [rule('/work/app', 'a')], linux, ['a']],
    ['dots that lead somewhere else', '/work/app/../other', [rule('/work/app', 'a')], linux, []],
    ['a session with no folder', undefined, [rule('/', 'a')], linux, []],
    ['the whole disk', '/anything/here', [rule('/', 'a')], linux, ['a']],
    ['home', '/home/dev/x', [rule('~', 'a')], linux, ['a']],
    ['a folder in home', '/home/dev/work/x', [rule('~/work', 'a')], linux, ['a']],
    ['several rules, with a repeated tag', '/work/app', [rule('/work', 'a', 'b'), rule('/work/app', 'B', 'c')], linux, ['a', 'b', 'c']],
    ['tags with spaces around them', '/work', [rule('/work', ' a ')], linux, ['a']],
    ['another case on Linux', '/Work/App', [rule('/work/app', 'a')], linux, []],
    ['another case on macOS', '/Work/App', [rule('/work/app', 'a')], mac, ['a']],
    ['either slash on Windows', 'C:\\Work\\app\\src', [rule('c:/work/app', 'a')], windows, ['a']],
    ['home on Windows', 'C:\\Users\\dev\\work', [rule('~\\work', 'a')], windows, ['a']],
    ['another drive', 'D:\\work', [rule('C:\\', 'a')], windows, []],
    ['a backslash in a name on Linux', '/work\\app', [rule('/work', 'a')], linux, []],
  ])('%s', (_name, cwd, rules, system, tags) => expect(autoTagsFor(cwd, rules, system)).toEqual(tags))
})

it('writes home as ~, and back', () => {
  expect(shortenHome('/home/dev/work', linux)).toBe('~/work')
  expect(shortenHome('/home/dev', linux)).toBe('~')
  expect(shortenHome('/home/developer', linux)).toBe('/home/developer')
  expect(shortenHome('C:\\Users\\dev\\work', windows)).toBe('~\\work')
  expect(expandHome('~/work', '/home/dev')).toBe('/home/dev/work')
  expect(expandHome('~', '/home/dev')).toBe('/home/dev')
  expect(expandHome('/~/x', '/home/dev')).toBe('/~/x')
})

it('adds tags to the rule a folder already has', () => {
  const rules = withRule([rule('~/work', 'a')], rule('~/work', 'A', 'b'))
  expect(rules).toEqual([rule('~/work', 'a', 'b')])
  expect(withRule(rules, rule('~/play', 'c'))).toEqual([...rules, rule('~/play', 'c')])
})
