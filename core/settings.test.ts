import { describe, expect, it } from 'vitest'
import { PRESETS } from './palette'
import { colorOfAgent, DEFAULT_SETTINGS, parseSettings, pickPreset, presetOf, settingsPatch } from './settings'

describe('parseSettings', () => {
  it('replaces only the invalid field', () => {
    expect(parseSettings({ scale: 99, density: 'compact' })).toEqual({ ...DEFAULT_SETTINGS, density: 'compact' })
    expect(parseSettings({ scale: 1.2, density: 'huge' })).toEqual({ ...DEFAULT_SETTINGS, scale: 1.2 })
  })

  it('goes back to Phosphor when either colour is invalid', () => {
    for (const bad of [{ accent: 'red', background: '#ffffff' }, { accent: '#ffffff', background: '#fff' }, { accent: '#ffffff' }]) {
      expect(parseSettings({ ...bad, glow: 10 })).toEqual({ ...DEFAULT_SETTINGS, glow: 10 })
    }
  })

  it('gives all defaults for anything that is not an object', () => {
    for (const raw of ['{bad', undefined, null, 7, []]) expect(parseSettings(raw)).toEqual(DEFAULT_SETTINGS)
  })
})

describe('settingsPatch', () => {
  it('accepts some fields and refuses bad or unknown ones', () => {
    expect(settingsPatch.safeParse({ density: 'compact' }).success).toBe(true)
    expect(settingsPatch.safeParse({ scale: 2 }).success).toBe(false)
    expect(settingsPatch.safeParse({ accent: 'red' }).success).toBe(false)
    expect(settingsPatch.safeParse({ colour: '#ff0000' }).success).toBe(false)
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
