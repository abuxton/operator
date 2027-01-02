import { describe, expect, it } from 'vitest'
import { PRESETS } from './palette'
import { colorOfAgent, DEFAULT_SETTINGS, parseState, pickPreset, presetOf, shownIn } from './settings'

describe('parseState', () => {
  it('replaces only the invalid field', () => {
    expect(parseState({ agentOrder: ['a'], walls: 'x' })).toEqual({ agentOrder: ['a'], walls: [] })
    for (const raw of ['{bad', undefined, null, 7, []]) expect(parseState(raw)).toEqual({ agentOrder: [], walls: [] })
  })
})

describe('colours', () => {
  const agents = { ...DEFAULT_SETTINGS, agentOrder: ['a', 'b', 'c'], agentColors: { c: '#123456' } }

  it('names the preset in use, or none', () => {
    expect(presetOf(DEFAULT_SETTINGS)).toBe('Phosphor')
    expect(presetOf({ ...PRESETS.Ice, accent: '#5CE1FF' })).toBe('Ice')
    expect(presetOf({ ...DEFAULT_SETTINGS, accent: '#00ff42' })).toBeNull()
  })

  it('clears agent colours when a preset is picked', () => {
    const next = { ...agents, ...pickPreset('Amber') }
    expect(presetOf(next)).toBe('Amber')
    expect(next.agentColors).toEqual({})
    expect(colorOfAgent(next, 'c')).not.toBe('#123456')
  })

  it('moves every agent without its own colour when the accent changes', () => {
    const next = { ...agents, accent: '#ff00ff' }
    expect(colorOfAgent(next, 'c')).toBe('#123456')
    for (const id of ['a', 'b']) expect(colorOfAgent(next, id)).not.toBe(colorOfAgent(agents, id))
  })
})

it('accessible mode replaces what moves and glows, and changes no setting', () => {
  const own = { ...DEFAULT_SETTINGS, glow: 80, rainFill: 120 }
  expect(shownIn(own, true)).toMatchObject({ rain: false, glow: 0, scanlines: false, rainFill: 0, columnOrder: 'agent-first', sound: false, accent: own.accent })
  expect(own).toMatchObject({ rain: true, glow: 80, scanlines: true, rainFill: 120 })
  expect(shownIn(own, false)).toBe(own)
})
