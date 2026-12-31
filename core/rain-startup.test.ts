import { describe, expect, it } from 'vitest'
import { createStartup, CYCLE_MS, SETTLE_MS } from './rain-startup'

const start = (over = {}) => createStartup({ cycleMs: CYCLE_MS, settleMs: SETTLE_MS, keepDownpour: false, reducedMotion: false, ...over })
type Startup = ReturnType<typeof start>
/** Runs in frames of 100 ms, up to `until` seconds from the start. */
const clock = (startup: Startup) => {
  let now = 0
  return (until: number) => {
    for (; now < until * 1000; now += 100) startup.tick(100)
    return startup.state().phase
  }
}

describe('start-up', () => {
  it('is Downpour for one cycle, then settles into Monitors', () => {
    const startup = start()
    const at = clock(startup)
    at(1)
    startup.dataReady()
    expect(at(5.9)).toBe('downpour')
    expect(at(6)).toBe('settling')
    expect(at(7.2)).toBe('settling')
    expect(at(7.3)).toBe('done')
    expect(startup.state().layout).toBe('monitors')
  })

  it('waits for data', () => {
    const startup = start()
    const at = clock(startup)
    expect(at(9)).toBe('downpour')
    startup.dataReady()
    expect(startup.state()).toEqual({ phase: 'settling', layout: 'monitors' })
  })

  it('waits while a session is being decoded', () => {
    const startup = start()
    startup.dataReady()
    const at = clock(startup)
    at(5)
    startup.hold(true)
    expect(at(8)).toBe('downpour')
    startup.hold(false)
    expect(startup.state().phase).toBe('settling')
  })

  it('can be skipped, or ended by choosing a layout', () => {
    const skipped = start()
    clock(skipped)(2)
    skipped.skip()
    expect(skipped.state()).toEqual({ phase: 'done', layout: 'monitors' })
    const chosen = start()
    clock(chosen)(2)
    chosen.skip('downpour')
    chosen.dataReady()
    expect(clock(chosen)(20)).toBe('done')
    expect(chosen.state().layout).toBe('downpour')
  })

  it('stays in Downpour when that is the setting', () => {
    const startup = start({ keepDownpour: true })
    startup.dataReady()
    expect(clock(startup)(6)).toBe('done')
    expect(startup.state().layout).toBe('downpour')
  })

  it('opens in Monitors with less motion', () => {
    expect(start({ reducedMotion: true, keepDownpour: true }).state()).toEqual({ phase: 'done', layout: 'monitors' })
  })
})
