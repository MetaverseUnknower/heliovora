import { describe, expect, it } from 'vitest'
import { SHOWCASE_SPECIES } from '../src/shared/speciesShowcase'
import { traitPhrase } from '../src/shared/traits'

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
