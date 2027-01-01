import { expect, it } from 'vitest'
import { matchesKitPhrase } from './eggs'

it.each(['guns, lots of guns', 'i need, guns lost of guns', 'Guns. Lots of GUNS!'])('%s is the phrase', (typed) => expect(matchesKitPhrase(typed)).toBe(true))
it.each(['guns', 'gunshot guns', '', 'a skill to review guns'])('"%s" is a search', (typed) => expect(matchesKitPhrase(typed)).toBe(false))
