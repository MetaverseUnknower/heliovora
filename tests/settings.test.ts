import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, musicVolume, pitchFromMouse, sanitizeSettings, voiceVolume } from '../src/shared/settings'

describe('player settings (playtest: "persistent settings for this and the language that people can set on the carrier")', () => {
  it('anything stored or sent comes back sane: a known language, levels 0..10', () => {
    expect(sanitizeSettings({ lang: 'ru', music: 9, voice: 2 })).toEqual({ lang: 'ru', music: 9, voice: 2, invertY: false })
    expect(sanitizeSettings({ lang: 'xx', music: 99, voice: -3 })).toEqual({ lang: DEFAULT_SETTINGS.lang, music: 10, voice: 0, invertY: false })
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(sanitizeSettings({ music: 'loud' })).toEqual(DEFAULT_SETTINGS)
  })
  it("the defaults: the fight's music louder than before (0.45), the callouts quieter (1)", () => {
    expect(musicVolume(0.65, DEFAULT_SETTINGS.music)).toBeCloseTo(0.65)
    expect(voiceVolume(DEFAULT_SETTINGS.voice)).toBeCloseTo(0.75)
  })
  it('turned all the way down is silent; up never past full volume', () => {
    expect(musicVolume(0.65, 0)).toBe(0)
    expect(voiceVolume(0)).toBe(0)
    expect(musicVolume(0.65, 10)).toBeLessThanOrEqual(1)
    expect(voiceVolume(10)).toBeLessThanOrEqual(1)
    expect(musicVolume(0.65, 8)).toBeGreaterThan(musicVolume(0.65, 6))
  })
})

describe('the mouse\'s up and down (playtest: "a toggle into settings that lets people change the inverted up and down with the mouse")', () => {
  it('not inverted unless chosen (was inverted by default until Nov 30)', () => {
    expect(DEFAULT_SETTINGS.invertY).toBe(false)
    expect(sanitizeSettings({}).invertY).toBe(false)
    expect(sanitizeSettings({ lang: 'fr', music: 4, voice: 4 }).invertY).toBe(false)
  })
  it('keeps your choice, and only a real yes or no', () => {
    expect(sanitizeSettings({ invertY: true }).invertY).toBe(true)
    expect(sanitizeSettings({ invertY: 'yes' }).invertY).toBe(false)
  })
  it('turns the mouse\'s pitch the other way when it is off', () => {
    expect(pitchFromMouse(10, true)).toBe(10) // down the screen: climb (a flight stick)
    expect(pitchFromMouse(10, false)).toBe(-10) // down the screen: dive
  })
})

import { aimPitchFromStick, fromSavedV1 } from '../src/shared/settings'
describe('aim not inverted by default (playtest Nov 30: "set the default aiming mode to not be inverted, and give the players a button to turn on inverted aim")', () => {
  it('a new player: not inverted', () => {
    expect(DEFAULT_SETTINGS.invertY).toBe(false)
    expect(sanitizeSettings({}).invertY).toBe(false)
  })
  it('a save from before (settings.v1): language and volumes kept, aim back to not inverted (inverted was the default, so a saved true was rarely a choice)', () => {
    expect(fromSavedV1({ lang: 'fr', music: 3, voice: 9, invertY: true })).toEqual({ lang: 'fr', music: 3, voice: 9, invertY: false })
    expect(fromSavedV1({ lang: 'ja', music: 6, voice: 6, invertY: false }).invertY).toBe(false)
  })
  it('the mouse: up climbs, unless inverted (then pulling back climbs)', () => {
    // mouseDy: the screen delta, down positive; pitch positive: nose up
    expect(pitchFromMouse(-10, false)).toBeGreaterThan(0)
    expect(pitchFromMouse(10, true)).toBeGreaterThan(0)
  })
  it('the phone stick: pushing up climbs, unless inverted (then pulling back climbs)', () => {
    // the stick's forward / back as +1 / -1; positive: nose (or turret) up
    expect(aimPitchFromStick(1, false)).toBe(1)
    expect(aimPitchFromStick(-1, false)).toBe(-1)
    expect(aimPitchFromStick(-1, true)).toBe(1)
    expect(aimPitchFromStick(0, true)).toBe(0)
  })
})
