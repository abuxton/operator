import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { parseEvents } from './events'

const read = async (name: string) =>
  (await parseEvents(fileURLToPath(new URL(`../__fixtures__/session-state/${name}/events.jsonl`, import.meta.url))))!
const at = (minute: number) => `2026-01-01T10:${String(minute).padStart(2, '0')}:00.000Z`

describe('parseEvents', () => {
  it('reads prompts, each with the model that answered it', async () => {
    const { prompts, version, startedAt, models } = await read('compactions')
    expect(prompts).toEqual([
      { content: 'big task', timestamp: at(1), model: 'claude-sonnet-4.5' },
      { content: 'carry on', timestamp: at(6), model: undefined },
    ])
    expect({ version, startedAt, models }).toEqual({ version: '1.0.75', startedAt: at(0), models: ['claude-sonnet-4.5'] })
  })

  it('reads compactions, and whether the person asked for them', async () => {
    const { compactions, baseline } = await read('compactions')
    expect(baseline).toBe(15000)
    expect(compactions).toEqual([
      { timestamp: at(4), before: 162697, forced: false, messagesReplaced: 80, tokensSaved: undefined, summary: 'Built the thing.', limit: undefined },
      { timestamp: at(7), before: 150000, forced: true, messagesReplaced: 40, tokensSaved: 120000, summary: undefined, limit: undefined },
    ])
  })

  it('leaves out what Copilot put in the conversation itself', async () => {
    expect((await read('review')).prompts.map(({ content }) => content)).toEqual(['look at my change'])
    expect((await read('measured')).prompts.map(({ content }) => content)).toEqual(['make a box'])
  })

  it('reads how full the context was, for the main conversation only', async () => {
    expect((await read('measured')).samples).toEqual([
      { timestamp: at(2), tokens: 30000, limit: undefined },
      { timestamp: at(4), tokens: 30100, limit: 128000 },
      { timestamp: at(9), tokens: 48000, limit: 128000 },
    ])
  })

  it('reads tools, files, skills and subagents', async () => {
    const { toolsUsed, agentTypes, files, activity, subagents } = await read('measured')
    expect(toolsUsed).toEqual(['create', 'task'])
    expect(agentTypes).toEqual(['explore'])
    expect(files).toEqual(['/home/dev/project/box.py', '/home/dev/project/b.json'])
    expect(activity).toEqual({
      tools: { count: 2, lastAt: at(6) }, files: { count: 2, lastAt: at(10) }, skills: [{ name: 'tidy', count: 1, lastAt: at(5) }],
    })
    expect(subagents).toEqual([{
      agentId: 'agent-1', type: 'explore', description: 'Look around', model: 'gpt-5-mini', peakTokens: 90000, outputTokens: 25, toolCalls: 1,
      running: false, lastAt: at(8),
    }])
  })

  it('gets through broken lines and fields of the wrong kind', async () => {
    const { prompts, toolsUsed, files, shutdown } = await read('malformed')
    expect({ prompts, toolsUsed, files, shutdown }).toMatchObject({ prompts: [{ content: 'still here' }], toolsUsed: [], files: [], shutdown: undefined })
  })

  it('gives null when the file could not be read to its end', async () => {
    expect(await parseEvents('x', async () => false)).toBeNull()
  })
})
