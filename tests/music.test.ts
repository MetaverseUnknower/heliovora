import { describe, expect, it } from 'vitest'
import { duck, musicFor, MUSIC } from '../src/shared/music'

const deck = { phase: 'waiting' as const, countdownLeftS: 0, inFight: false, ended: null }

describe('musicFor (which track, when)', () => {
  it('plays the carrier music on the deck', () => {
    expect(musicFor(deck)).toBe('deck')
    expect(musicFor({ ...deck, phase: 'countdown', countdownLeftS: 25 })).toBe('deck')
  })
  it('brings in Launch Authorization for the last 12 s of the countdown, through the launch', () => {
    expect(MUSIC.launch.lengthS).toBeCloseTo(12 + 8, 0) // it lands as the launch ends
    expect(musicFor({ ...deck, phase: 'countdown', countdownLeftS: 12 })).toBe('launch')
    expect(musicFor({ ...deck, phase: 'launching' })).toBe('launch')
  })
  it('plays Starfall Protocol in the fight, but not for those still on the deck', () => {
    expect(musicFor({ ...deck, phase: 'fighting', inFight: true })).toBe('battle')
    expect(musicFor({ ...deck, phase: 'fighting', inFight: false })).toBe('deck')
  })
  it('plays victory or defeat right through, even once everyone is back on the deck, then the carrier music', () => {
    expect(musicFor({ ...deck, phase: 'won', ended: { kind: 'won', ago: 1 } })).toBe('victory')
    expect(musicFor({ ...deck, ended: { kind: 'won', ago: MUSIC.victory.lengthS - 1 } })).toBe('victory')
    expect(musicFor({ ...deck, ended: { kind: 'won', ago: MUSIC.victory.lengthS + 0.1 } })).toBe('deck')
    expect(musicFor({ ...deck, phase: 'lost', ended: { kind: 'lost', ago: 2 } })).toBe('defeat')
    expect(musicFor({ ...deck, ended: { kind: 'lost', ago: MUSIC.defeat.lengthS + 0.1 } })).toBe('deck')
  })
})

describe('ducking under the cockpit voice', () => {
  it('drops the music while a callout is speaking, so the warning is heard over the battle', () => {
    expect(duck(0.6, true)).toBeCloseTo(0.36) // to 60% (DUCK: the voice is quieter now, so the music needn't dip so far)
    expect(duck(0.6, true)).toBeLessThan(0.6 * 0.75)
    expect(duck(0.6, false)).toBe(0.6)
  })
})
