import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPlayer, gainOf } from './player'
import { settleClacks } from './recipes'

/** An audio context that makes nothing audible, and counts what is asked of it. */
function fakeContext() {
  const made = { buses: [] as FakeNode[], sources: 0 }
  class FakeNode {
    gain = param()
    frequency = param()
    delayTime = param()
    Q = param()
    connected = true
    connect<T>(to: T): T { return to }
    disconnect() { this.connected = false }
    start() { made.sources++ }
    stop() {}
  }
  const param = () => ({ value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), cancelScheduledValues: vi.fn() })
  const node = () => new FakeNode()
  const context = {
    currentTime: 0, sampleRate: 8000, destination: node(), state: 'suspended',
    createGain: () => { const gain = node(); made.buses.push(gain); return gain },
    createOscillator: node, createBiquadFilter: node, createDelay: node, createWaveShaper: node, createBufferSource: node,
    createBuffer: (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
    resume: vi.fn(async () => { context.state = 'running' }),
    suspend: vi.fn(async () => { context.state = 'suspended' }),
  }
  return { context: context as unknown as AudioContext, fake: context, made }
}

/** A player with its own context. */
function setUp(volume = 0.5, quiet = () => false) {
  const { context, fake, made } = fakeContext()
  const create = vi.fn(() => context)
  const player = createPlayer({ create, volume, quiet })
  return { player, create, fake, made }
}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

test('the volume is a curve, and off is silent', () => {
  expect(gainOf({ sound: true, volume: 100 })).toBe(1)
  expect(gainOf({ sound: true, volume: 60 })).toBeCloseTo(0.44, 2)
  expect(gainOf({ sound: false, volume: 60 })).toBe(0)
})

test('a new sound ends the one before it', () => {
  const { player, made } = setUp()
  player.play('load', { screen: 1 })
  player.play('load', { screen: 2 })
  vi.advanceTimersByTime(100)
  const { buses } = made
  expect(buses.filter((bus) => !bus.connected)).toHaveLength(1)
})

test('muted, nothing is made at all', () => {
  const { player, create } = setUp(0)
  player.play('boot')
  expect(create).not.toHaveBeenCalled()
  expect(player.playing).toBeNull()
})

test('muting stops what plays', () => {
  const { player, fake, made } = setUp()
  player.play('boot')
  fake.currentTime = 1
  player.setVolume(0)
  expect(player.playing).toBeNull()
  const [, at] = made.buses.flatMap(({ gain }) => gain.linearRampToValueAtTime.mock.calls).find(([to]) => to === 0)!
  expect(at).toBeLessThanOrEqual(1.1)
  vi.advanceTimersByTime(200)
  expect(fake.suspend).toHaveBeenCalled()
})

test('nothing plays while nobody can see the window', () => {
  const { player, create } = setUp(0.5, () => true)
  player.play('load', { screen: 1 })
  expect(create).not.toHaveBeenCalled()
})

test('the audio device rests between sounds', async () => {
  const { player, fake } = setUp()
  player.play('boot')
  expect(fake.resume).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(2500)
  expect(fake.suspend).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1000)
  expect(fake.suspend).toHaveBeenCalledTimes(1)
  expect(player.playing).toBeNull()
  player.play('load', { screen: 1 })
  expect(fake.resume).toHaveBeenCalledTimes(2)
})

test('broken audio is said once, and nothing else happens', () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const player = createPlayer({ create: () => { throw new Error('no audio') }, volume: 1, quiet: () => false })
  player.play('boot')
  player.play('load', { screen: 1 })
  player.stop()
  expect(error).toHaveBeenCalledTimes(1)
  error.mockRestore()
})

test('a clack for each session that lands, 12 at most, all within the glide', () => {
  expect(settleClacks({ sessions: 0, durationMs: 1300 })).toEqual([])
  expect(settleClacks({ sessions: 3, durationMs: 1300 })).toHaveLength(3)
  const many = settleClacks({ sessions: 60, durationMs: 1300 })
  expect(many).toHaveLength(12)
  expect(many).toEqual([...many].sort((a, b) => a - b))
  expect(Math.max(...many)).toBeLessThan(1.3)
})
