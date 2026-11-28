import { describe, expect, it } from 'vitest'
import { pilotCue, CueState } from '../src/shared/cues'

const calm: CueState = { held: false, phone: false, tendrilOnMe: false, tooClose: false, outOfBounds: false, riftOpen: false, inRange: true }

describe('pilotCue (one line under the reticle: what to do right now)', () => {
  it('says nothing when nothing is happening', () => {
    expect(pilotCue(calm)).toEqual({ text: '', tone: 'none' })
  })
  it('calls the opening: fire when in range, close in when not', () => {
    expect(pilotCue({ ...calm, riftOpen: true })).toEqual({ text: 'RIFT OPEN — FIRE!', tone: 'go' })
    expect(pilotCue({ ...calm, riftOpen: true, inRange: false })).toEqual({ text: 'RIFT OPEN — GET IN RANGE', tone: 'go' })
  })
  it('warns of a tendril coming for you, with the key that dodges it', () => {
    expect(pilotCue({ ...calm, tendrilOnMe: true })).toEqual({ text: 'TENDRIL! DODGE (1)', tone: 'danger' })
    expect(pilotCue({ ...calm, tendrilOnMe: true, phone: true })).toEqual({ text: 'TENDRIL! DODGE (JUMP)', tone: 'danger' })
  })
  it('puts being caught first, then the tendril, the corona, the edge, and the opening last', () => {
    const all: CueState = { held: true, phone: false, tendrilOnMe: true, tooClose: true, outOfBounds: true, riftOpen: true, inRange: true }
    expect(pilotCue(all).text).toBe('CAUGHT! MASH A / D TO BREAK FREE')
    expect(pilotCue({ ...all, held: false }).text).toBe('TENDRIL! DODGE (1)')
    expect(pilotCue({ ...all, held: false, tendrilOnMe: false }).text).toBe('TOO CLOSE TO THE STAR')
    expect(pilotCue({ ...all, held: false, tendrilOnMe: false, tooClose: false }).text).toBe('RETURN TO THE FIGHT')
  })
})
