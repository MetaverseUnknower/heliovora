import { describe, expect, it } from 'vitest'
import { LANGS, STRINGS, tr } from '../src/shared/i18n'

describe('i18n (playtest: "a language selector ... the 8 most popular languages on Decentraland")', () => {
  it('offers nine languages, English first (German added on request)', () => {
    expect(LANGS.map((l) => l.code)).toEqual(['en', 'es', 'pt', 'fr', 'de', 'ru', 'zh', 'ja', 'ko'])
  })
  it('every language has every string English has, and none empty', () => {
    const keys = Object.keys(STRINGS.en)
    for (const l of LANGS) {
      expect(Object.keys(STRINGS[l.code]).sort()).toEqual([...keys].sort())
      for (const k of keys) expect(STRINGS[l.code][k as keyof typeof STRINGS.en].length).toBeGreaterThan(0)
    }
  })
  it('keeps every {placeholder} in every translation', () => {
    for (const k of Object.keys(STRINGS.en) as (keyof typeof STRINGS.en)[]) {
      const want = (STRINGS.en[k].match(/\{\w+\}/g) ?? []).sort()
      for (const l of LANGS) expect((STRINGS[l.code][k].match(/\{\w+\}/g) ?? []).sort()).toEqual(want)
    }
  })
  it('fills in numbers, and falls back to English for an unknown language', () => {
    expect(tr('en', 'launchIn', { n: 12 })).toBe('LAUNCH IN 12')
    expect(tr('es', 'inRange', { m: 240 })).toBe('EN RANGO · 240 m')
    expect(tr('xx' as never, 'launching')).toBe('LAUNCHING')
  })
})
