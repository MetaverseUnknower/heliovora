import { describe, expect, it } from 'vitest'
import { celebrate, CHEER_EVERY_S } from '../src/shared/celebrate'
import { MUSIC } from '../src/shared/music'

describe('celebrate (winners cheer back on the deck while Victory plays)', () => {
  const s = { winner: true, onDeck: true, sinceWonS: 16, lastCheerS: -1e9, lastEmote: null as null | 'handsair' | 'clap' }
  it('starts with hands in the air, then claps, then hands again, every CHEER_EVERY_S', () => {
    expect(celebrate(s)).toBe('handsair')
    expect(celebrate({ ...s, lastCheerS: 16 - CHEER_EVERY_S, lastEmote: 'handsair' })).toBe('clap')
    expect(celebrate({ ...s, lastCheerS: 16 - CHEER_EVERY_S, lastEmote: 'clap' })).toBe('handsair')
    expect(celebrate({ ...s, lastCheerS: 16 - CHEER_EVERY_S / 2, lastEmote: 'clap' })).toBeNull() // not yet
  })
  it('only winners, only on the deck, only while Victory is still playing', () => {
    expect(celebrate({ ...s, winner: false })).toBeNull()
    expect(celebrate({ ...s, onDeck: false })).toBeNull() // still watching the victory shot
    expect(celebrate({ ...s, sinceWonS: MUSIC.victory.lengthS + 0.1 })).toBeNull()
  })
})
