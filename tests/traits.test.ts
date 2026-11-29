import { describe, expect, it } from 'vitest'
import { SHOWCASE_SPECIES } from '../src/shared/speciesShowcase'
import { traitIn, traitPhrase } from '../src/shared/traits'
import { LANGS } from '../src/shared/i18n'

describe('the showcase reads its traits plainly (the game\'s data says "none radiation", "humid moisture")', () => {
  it('rewords the awkward ones', () => {
    expect(traitPhrase('none radiation')).toBe('no radiation')
    expect(traitPhrase('humid moisture')).toBe('humid climate')
    expect(traitPhrase('temperate temperature')).toBe('temperate')
    expect(traitPhrase('micro gravity')).toBe('microgravity')
    expect(traitPhrase('iron rich soil')).toBe('iron-rich soil')
    expect(traitPhrase('iron_rich soil')).toBe('iron-rich soil')
    expect(traitPhrase('calcium soil')).toBe('calcium-rich soil')
  })
  it('leaves the good ones alone', () => {
    expect(traitPhrase('dense atmosphere')).toBe('dense atmosphere')
    expect(traitPhrase('low gravity')).toBe('low gravity')
    expect(traitPhrase('organic soil')).toBe('organic soil')
  })
  it('no trait on show repeats its own category or reads "none"', () => {
    for (const s of SHOWCASE_SPECIES)
      for (const t of s.traits.map(traitPhrase)) {
        expect(t).not.toMatch(/none|temperature$|moisture$|_/)
      }
  })
})

describe('traits in the player\'s language', () => {
  it('every trait on show reads in all nine languages (none left in English)', () => {
    for (const l of LANGS) {
      if (l.code === 'en') continue
      for (const s of SHOWCASE_SPECIES)
        for (const raw of s.traits) {
          if (l.code === 'de' && traitPhrase(raw) === 'warm') continue // the same word in German
          expect([l.code, traitIn(raw, l.code)]).not.toEqual([l.code, traitPhrase(raw)])
        }
    }
  })
  it('English stays as it was; an unknown trait falls back to it', () => {
    expect(traitIn('humid moisture', 'en')).toBe('humid climate')
    expect(traitIn('purple sky', 'de')).toBe('purple sky')
    expect(traitIn('none radiation', 'es')).toBe('sin radiación')
  })
  it('no translation carries a comma (they\'re listed comma-separated)', () => {
    for (const l of LANGS) for (const s of SHOWCASE_SPECIES) for (const raw of s.traits) expect(traitIn(raw, l.code)).not.toMatch(/[,、]/)
  })
})
