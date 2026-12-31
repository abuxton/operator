import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, parseSettings, settingsPatch } from './settings'

describe('parseSettings', () => {
  it('replaces only the invalid field', () => {
    expect(parseSettings({ scale: 99, density: 'compact' })).toEqual({ scale: 1, density: 'compact' })
    expect(parseSettings({ scale: 1.2, density: 'huge' })).toEqual({ scale: 1.2, density: 'default' })
  })

  it('gives all defaults for anything that is not an object', () => {
    for (const raw of ['{bad', undefined, null, 7, []]) expect(parseSettings(raw)).toEqual(DEFAULT_SETTINGS)
  })
})

describe('settingsPatch', () => {
  it('accepts some fields and refuses bad or unknown ones', () => {
    expect(settingsPatch.safeParse({ density: 'compact' }).success).toBe(true)
    expect(settingsPatch.safeParse({ scale: 2 }).success).toBe(false)
    expect(settingsPatch.safeParse({ colour: 'red' }).success).toBe(false)
  })
})
