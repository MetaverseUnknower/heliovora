import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, musicVolume, sanitizeSettings, voiceVolume } from '../src/shared/settings'

describe('player settings (playtest: "persistent settings for this and the language that people can set on the carrier")', () => {
  it('anything stored or sent comes back sane: a known language, levels 0..10', () => {
    expect(sanitizeSettings({ lang: 'ru', music: 9, voice: 2 })).toEqual({ lang: 'ru', music: 9, voice: 2 })
    expect(sanitizeSettings({ lang: 'xx', music: 99, voice: -3 })).toEqual({ lang: DEFAULT_SETTINGS.lang, music: 10, voice: 0 })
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
