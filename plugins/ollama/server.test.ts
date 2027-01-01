import fs from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sessionRecord } from '../../core/contract'
import { createServer, parseMetrics } from './server'

const MINUTE = 60_000
const at = (day: number, hour: number, minute = 0) => new Date(2027, 0, day, hour, minute).getTime()

let root: string
let dir: string
let dataDir: string
let now: number
let server: http.Server
let port: string
let asked: string[]
/** What the server answers, by path. Anything else is a 404. */
let answers: Record<string, string>

const model = (name: string, expires = '2027-01-01T12:00:00Z') => ({ name, model: name, size: 1, expires_at: expires, context_length: 4096 })
const loaded = (...models: object[]) => { answers['/api/ps'] = JSON.stringify({ models }) }
const metrics = ({ requests = 0, prompt = 0, cached = 0, completion = 0, running = 0, waiting = 0, loads = 1, memory = 5 } = {}) => {
  answers['/metrics'] = [
    '# HELP ollama_requests_total Finished requests by HTTP status.', '# TYPE ollama_requests_total counter',
    `ollama_requests_running ${running}`, `ollama_requests_waiting ${waiting}`,
    `ollama_requests_total{status="200"} ${requests}`, 'ollama_requests_total{status="499"} 0',
    `ollama_prompt_tokens_total ${prompt}`, `ollama_cached_tokens_total ${cached}`, `ollama_completion_tokens_total ${completion}`,
    `ollama_model_loads_total{outcome="success"} ${loads}`, `ollama_memory_bytes{device="gpu"} ${memory}`, '',
  ].join('\n')
}
const listen = (on = 0) => new Promise<void>((resolve) => {
  server = http.createServer((request, response) => {
    asked.push(`${request.method} ${request.url}`)
    const text = answers[request.url!]
    response.writeHead(text === undefined ? 404 : 200).end(text)
  }).listen(on, '127.0.0.1', () => { port = String((server.address() as AddressInfo).port); resolve() })
})
const close = () => new Promise((resolve) => { server.close(resolve); server.closeAllConnections() })

beforeEach(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'operator-model-server-'))
  dir = path.join(root, 'theirs')
  dataDir = path.join(root, 'own')
  fs.mkdirSync(dir)
  now = at(1, 10)
  asked = []
  answers = {}
  await listen()
})
afterEach(async () => {
  await close()
  fs.rmSync(root, { recursive: true, force: true })
})
const platform = (over = {}) => createServer({ dir, dataDir, port, log: () => {}, now: () => now, ...over })

describe('parseMetrics', () => {
  it('adds up the requests, whatever came of them', () => {
    metrics({ requests: 7, prompt: 100, cached: 40, completion: 9, running: 1 })
    expect(parseMetrics(answers['/metrics'])).toMatchObject({ requests: 7, prompt: 100, cached: 40, completion: 9, busy: true })
  })

  it("doesn't take another program's metrics for Ollama's", () => {
    expect(parseMetrics('go_goroutines 7\n')).toBeUndefined()
    expect(parseMetrics('<html>')).toBeUndefined()
  })
})

describe('ollama/server', () => {
  it('shows the loaded models without tokens while the server reports none', async () => {
    loaded(model('llama3.2:3b'))
    const records = await platform().scan()
    expect(records).toEqual([{
      nativeId: 'server-2027-01-01', title: 'Ollama server', createdAt: new Date(now).toISOString(), updatedAt: new Date(now).toISOString(),
      status: 'idle', where: 'server', kind: 'chat', promptCount: 0, toolsUsed: [], agentTypes: [], models: ['llama3.2:3b'],
      contextMissing: 'not-recorded', badges: ['SERVER'],
    }])
    expect(sessionRecord.safeParse(records[0]).success).toBe(true)
  })

  it('shows nothing for a server that is not used', async () => {
    loaded()
    metrics({ requests: 50, prompt: 9 })
    expect(await platform().scan()).toEqual([])
  })

  it('takes a model that was just used for one at work', async () => {
    const ours = platform()
    const status = async () => (await ours.scan())[0].status
    loaded(model('a'))
    expect(await status()).toBe('idle')
    now += MINUTE
    loaded(model('a', '2027-01-01T12:05:00Z'))
    expect(await status()).toBe('running')
    const used = new Date(now).toISOString()
    now += MINUTE
    expect(await ours.scan()).toMatchObject([{ status: 'idle', updatedAt: used }])
    loaded()
    expect(await ours.scan()).toMatchObject([{ status: 'ended', models: ['a'], updatedAt: used }])
  })

  it('counts only what was added since it first looked', async () => {
    const ours = platform()
    loaded(model('a'))
    metrics({ requests: 10, prompt: 1000, cached: 500, completion: 100 })
    expect(await ours.scan()).toMatchObject([{ promptCount: 0, daily: [{ date: '2027-01-01', inputTokens: 0, outputTokens: 0 }] }])
    metrics({ requests: 12, prompt: 1300, cached: 600, completion: 150 })
    const [record] = await ours.scan()
    expect(record).toMatchObject({
      status: 'running', promptCount: 2, daily: [{ date: '2027-01-01', inputTokens: 300, outputTokens: 50 }],
      usage: { inputTokens: 200, cacheReadTokens: 100, cacheCreationTokens: 0, outputTokens: 50, byModel: [{ model: 'Every Ollama model' }] },
    })
    expect(sessionRecord.safeParse(record).success).toBe(true)
  })

  it('goes on counting after the server restarts, and after Operator does', async () => {
    loaded(model('a'))
    metrics({ prompt: 100 })
    await platform().scan()
    metrics({ prompt: 250 })
    await platform().scan()
    metrics({ prompt: 40 })
    expect(await platform().scan()).toMatchObject([{ daily: [{ inputTokens: 190 }] }])
  })

  it('starts a new session at midnight, and keeps each for 30 days', async () => {
    const ours = platform()
    now = at(1, 23, 59)
    loaded(model('a'))
    metrics({ prompt: 100 })
    await ours.scan()
    metrics({ prompt: 110 })
    await ours.scan()
    now = at(2, 0, 1)
    metrics({ prompt: 130 })
    expect((await ours.scan()).map(({ nativeId, status, daily }) => [nativeId, status, daily])).toEqual([
      ['server-2027-01-01', 'ended', [{ date: '2027-01-01', inputTokens: 10, outputTokens: 0 }]],
      ['server-2027-01-02', 'running', [{ date: '2027-01-02', inputTokens: 20, outputTokens: 0 }]],
    ])
    loaded()
    metrics({ prompt: 130, memory: 0 })
    now = at(31, 23)
    expect((await ours.scan()).map(({ nativeId }) => nativeId)).toEqual(['server-2027-01-02'])
  })

  it('keeps the day while the server is off and on again', async () => {
    const ours = platform()
    loaded(model('a'))
    metrics({ prompt: 100 })
    await ours.scan()
    metrics({ prompt: 110 })
    await ours.scan()
    const before = port
    await close()
    expect(await ours.scan()).toMatchObject([{ status: 'ended', daily: [{ inputTokens: 10 }] }])
    const off = { available: true, reason: `Ollama's server isn't running, or doesn't use port ${before}. What it did earlier is still here.` }
    expect(await ours.detect()).toEqual(off)
    expect(await platform({ port: before }).detect()).toEqual(off)
    await listen(Number(before))
    metrics({ prompt: 5 })
    expect(await ours.scan()).toMatchObject([{ status: 'running', daily: [{ inputTokens: 15 }] }])
    expect(await ours.detect()).toEqual({ available: true })
  })

  it('gains tokens once a newer Ollama is there, without a restart of Operator', async () => {
    const ours = platform()
    loaded(model('a'))
    await ours.scan()
    await ours.scan()
    // Ollama logs each of these, so it isn't asked every time.
    expect(asked.filter((line) => line === 'GET /metrics')).toHaveLength(1)
    now += 11 * MINUTE
    metrics({ prompt: 100 })
    await ours.scan()
    metrics({ prompt: 120 })
    expect(await ours.scan()).toMatchObject([{ daily: [{ inputTokens: 20 }] }])
  })

  it('asks for the models only when something happened, if the counts can tell', async () => {
    const ours = platform()
    loaded(model('a'))
    metrics({ requests: 1 })
    await ours.scan()
    await ours.scan()
    expect(asked.filter((line) => line === 'GET /api/ps')).toHaveLength(1)
    metrics({ requests: 2 })
    await ours.scan()
    expect(asked.filter((line) => line === 'GET /api/ps')).toHaveLength(2)
    expect(new Set(asked)).toEqual(new Set(['GET /metrics', 'GET /api/ps']))
  })

  it('knows from the last look whether the server is on, and asks only if there was none since', async () => {
    const ours = platform()
    loaded(model('a'))
    await ours.scan()
    const before = asked.length
    expect(await ours.detect()).toEqual({ available: true })
    expect(asked).toHaveLength(before)
    await ours.detect()
    expect(asked).toHaveLength(before + 1)
  })

  it('takes another program on the port for no server', async () => {
    for (const text of ['hello', '[]', '{"models":"many"}', `{"models":[],"x":"${'y'.repeat(1 << 21)}"}`]) {
      answers['/api/ps'] = text
      expect(await platform().scan(), text.slice(0, 20)).toEqual([])
      expect(await platform().detect()).toEqual({ available: false, reason: `Ollama's server isn't running, or doesn't use port ${port}. Nothing is wrong: it starts to show when the server does.` })
    }
  })

  it('asks nothing of a port that is not one', async () => {
    for (const wrong of ['0', '70000', 'abc', '11434.5', `127.0.0.1:${port}`, 'example.com:80', '']) {
      const ours = platform({ port: wrong })
      expect(await ours.detect(), wrong).toMatchObject({ available: false, problem: 'needs-setup' })
      expect(await ours.scan()).toEqual([])
    }
    expect(asked).toEqual([])
  })

  it('says when Ollama is not there', async () => {
    fs.rmdirSync(dir)
    expect(await platform().detect()).toEqual({ available: false, problem: 'not-installed', reason: `It looked in ${dir}` })
    expect(asked).toEqual([])
  })

  it('gives up on a server that never answers', async () => {
    server.removeAllListeners('request')
    const before = Date.now()
    expect(await platform({ timeout: 50 }).scan()).toEqual([])
    expect(Date.now() - before).toBeLessThan(1000)
  })

  it('starts over from a damaged file, and looks once at a time', async () => {
    fs.mkdirSync(dataDir)
    fs.writeFileSync(path.join(dataDir, 'server.json'), '{"days":')
    loaded(model('a'))
    metrics()
    const log = vi.fn()
    const ours = platform({ log })
    await Promise.all([ours.scan(), ours.scan()])
    expect(asked).toHaveLength(2)
    expect(await ours.scan()).toHaveLength(1)
    expect(log).not.toHaveBeenCalled()
  })
})
