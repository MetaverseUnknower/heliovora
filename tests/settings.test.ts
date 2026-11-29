import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, musicVolume, pitchFromMouse, sanitizeSettings, voiceVolume } from '../src/shared/settings'

describe('player settings (playtest: "persistent settings for this and the language that people can set on the carrier")', () => {
  it('anything stored or sent comes back sane: a known language, levels 0..10', () => {
    expect(sanitizeSettings({ lang: 'ru', music: 9, voice: 2 })).toEqual({ lang: 'ru', music: 9, voice: 2, invertY: true })
    expect(sanitizeSettings({ lang: 'xx', music: 99, voice: -3 })).toEqual({ lang: DEFAULT_SETTINGS.lang, music: 10, voice: 0, invertY: true })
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
  it('flies as before by default: pull back to climb', () => {
    expect(DEFAULT_SETTINGS.invertY).toBe(true)
    expect(sanitizeSettings({}).invertY).toBe(true)
    expect(sanitizeSettings({ lang: 'fr', music: 4, voice: 4 }).invertY).toBe(true) // saved before the toggle existed
  })
  it('keeps your choice, and only a real yes or no', () => {
    expect(sanitizeSettings({ invertY: false }).invertY).toBe(false)
    expect(sanitizeSettings({ invertY: 'no' }).invertY).toBe(true)
  })
  it('turns the mouse\'s pitch the other way when it is off', () => {
    expect(pitchFromMouse(10, true)).toBe(10) // down the screen: climb (a flight stick)
    expect(pitchFromMouse(10, false)).toBe(-10) // down the screen: dive
  })
})
