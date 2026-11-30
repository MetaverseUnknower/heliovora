import { describe, expect, it } from 'vitest'
import { pilotCue, CueState } from '../src/shared/cues'

const calm: CueState = { held: false, phone: false, tendrilOnMe: false, tooClose: false, outOfBounds: false, riftOpen: false, inRange: true }

describe('pilotCue (one line under the reticle: what to do right now)', () => {
  it('says nothing when nothing is happening', () => {
    expect(pilotCue(calm)).toEqual({ key: '', tone: 'none' })
  })
  it('calls the opening: fire when in range, close in when not', () => {
    expect(pilotCue({ ...calm, riftOpen: true })).toEqual({ key: 'riftFire', tone: 'go' })
    expect(pilotCue({ ...calm, riftOpen: true, inRange: false })).toEqual({ key: 'riftRange', tone: 'go' })
  })
  it('warns of a tendril coming for you, with the key that dodges it', () => {
    expect(pilotCue({ ...calm, tendrilOnMe: true })).toEqual({ key: 'tendrilKeys', tone: 'danger' })
    expect(pilotCue({ ...calm, tendrilOnMe: true, phone: true })).toEqual({ key: 'tendrilJump', tone: 'danger' })
  })
  it('puts being caught first, then the tendril, the corona, the edge, and the opening last', () => {
    const all: CueState = { held: true, phone: false, tendrilOnMe: true, tooClose: true, outOfBounds: true, riftOpen: true, inRange: true }
    expect(pilotCue(all).key).toBe('caughtKeys')
    expect(pilotCue({ ...all, held: false }).key).toBe('tendrilKeys')
    expect(pilotCue({ ...all, held: false, tendrilOnMe: false }).key).toBe('tooClose')
    expect(pilotCue({ ...all, held: false, tendrilOnMe: false, tooClose: false }).key).toBe('returnFight')
  })
})

describe('waking it (the star sleeps, a lightless black mass, until three shots wake it)', () => {
  it('tells you to shoot it, counting the shots that stir it, or to get in range first', () => {
    expect(pilotCue({ ...calm, asleep: 0 })).toEqual({ key: 'wakeFire', tone: 'go', params: { n: 0, of: 3 } })
    expect(pilotCue({ ...calm, asleep: 2 })).toEqual({ key: 'wakeFire', tone: 'go', params: { n: 2, of: 3 } })
    expect(pilotCue({ ...calm, asleep: 1, inRange: false })).toEqual({ key: 'wakeRange', tone: 'go', params: { n: 1, of: 3 } })
  })
  it('still puts the edge of the arena first', () => {
    expect(pilotCue({ ...calm, asleep: 0, outOfBounds: true }).key).toBe('returnFight')
  })
})

import { STRINGS } from '../src/shared/i18n'
describe("the phone's tendril prompts name the button the phone shows (its DODGE label, arena.ts)", () => {
  for (const [lang, s] of Object.entries(STRINGS))
    it(lang, () => {
      expect(s.caughtJump).toContain(s.actDodge)
      expect(s.tendrilJump).toContain(s.actDodge)
    })
})
