import { expect, it, vi } from 'vitest'
import { searchSkills } from './search'

const found = { skills: [{ id: 'harbour/kit/anchor', name: 'anchor', source: 'harbour/kit', installs: 3 }] }
const answer = (body: unknown, status = 200) => vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }))

it('asks once, with only the words', async () => {
  const fetch = answer(found)
  expect(await searchSkills('review a & b', { fetch })).toMatchObject([{ id: 'anchor' }])
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(fetch.mock.calls[0][0]).toBe('https://skills.sh/api/search?q=review+a+%26+b')
  expect(fetch.mock.calls[0][1]).toMatchObject({ credentials: 'omit', redirect: 'error' })
})

it('asks at the other name of the same site when the first sends it on, and nowhere else', async () => {
  const asked: string[] = []
  const fetch = async (url: string) => {
    asked.push(new URL(url).host)
    if (asked.length === 1) throw new TypeError('redirected')
    return new Response(JSON.stringify(found))
  }
  expect(await searchSkills('x', { fetch })).toHaveLength(1)
  expect(asked).toEqual(['skills.sh', 'www.skills.sh'])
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
