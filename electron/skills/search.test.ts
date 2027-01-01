import { expect, it, vi } from 'vitest'
import { searchSkills } from './search'

const found = { skills: [{ id: 'harbour/kit/anchor', name: 'anchor', source: 'harbour/kit', installs: 3 }] }
const answer = (body: unknown, status = 200) => vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }))

it('asks for the useful words of a sentence too, and puts first what several found', async () => {
  const skill = (name: string) => ({ id: `harbour/kit/${name}`, name, source: 'harbour/kit', installs: 1 })
  const answers: Record<string, string[]> = { 'add shields and badges': ['docs'], shields: ['shields-badges'], badges: ['medals', 'shields-badges'] }
  const fetch = vi.fn(async (url: string) => new Response(JSON.stringify({ skills: answers[new URL(url).searchParams.get('q')!].map(skill) })))
  expect((await searchSkills('add shields and badges', { fetch })).map(({ id }) => id)).toEqual(['shields-badges', 'docs'])
  expect(fetch).toHaveBeenCalledTimes(3)
})

it('finds nothing for nonsense, although the list has something for any word', async () => {
  const fetch = vi.fn(async (url: string) => new Response(JSON.stringify(url.includes('+') ? { skills: [] } : found)))
  expect(await searchSkills('zzqxv nonexistent plover', { fetch })).toEqual([])
})

it('shows what came when only some of them are answered', async () => {
  const fetch = vi.fn(async (url: string) => (url.includes('review+') ? new Response('', { status: 503 }) : new Response(JSON.stringify(found))))
  expect(await searchSkills('review anchors', { fetch })).toHaveLength(1)
  await expect(searchSkills('review ports', { fetch })).rejects.toThrow('503')
})

it('asks once for one word, with only that', async () => {
  const fetch = answer(found)
  expect(await searchSkills('a&b', { fetch })).toMatchObject([{ id: 'anchor' }])
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(fetch.mock.calls[0][0]).toBe('https://skills.sh/api/search?q=a%26b')
  expect(fetch.mock.calls[0][1]).toMatchObject({ credentials: 'omit', redirect: 'error' })
})

it('sends nothing when nothing is left to search for', async () => {
  const fetch = answer(found)
  await expect(searchSkills('  ', { fetch })).rejects.toThrow('Say what it should do')
  expect(fetch).not.toHaveBeenCalled()
})

it('has words for each way it can go wrong', async () => {
  await expect(searchSkills('x', { fetch: answer('', 429) })).rejects.toThrow('too many questions')
  await expect(searchSkills('x', { fetch: answer('', 503) })).rejects.toThrow('503')
  await expect(searchSkills('x', { fetch: answer('<html>') })).rejects.toThrow("doesn't know")
  await expect(searchSkills('x', { fetch: answer({ other: 1 }) })).rejects.toThrow("doesn't know")
  await expect(searchSkills('x', { fetch: vi.fn(async () => { throw new Error('ECONNREFUSED') }) })).rejects.toThrow("couldn't be reached")
  const never = vi.fn((_url: string, { signal }: RequestInit) => new Promise<Response>((_, reject) => signal!.addEventListener('abort', () => reject(signal!.reason))))
  await expect(searchSkills('x', { fetch: never, limitMs: 20 })).rejects.toThrow("didn't answer in time")
})
