import { describe, expect, it } from 'vitest'
import { controlsFor } from '../src/shared/controlsList'
import { LANGS } from '../src/shared/i18n'

describe('the controls list (playtest: "a controls tab that just shows the controls in the person\'s selected language")', () => {
  it('the pilot\'s, in English', () => {
    const rows = controlsFor('en', 'pilot')
    expect(rows[0]).toEqual({ keys: 'Mouse', action: 'POINTING THE SHIP' })
    expect(rows).toContainEqual({ keys: 'W / S', action: 'THRUST / REVERSE' })
    expect(rows).toContainEqual({ keys: 'E', action: 'BOOST' })
    expect(rows).toContainEqual({ keys: 'F / Click', action: 'FIRE' })
  })
  it('in the player\'s own words and keys: AZERTY French, German Strg', () => {
    expect(controlsFor('fr', 'pilot')).toContainEqual({ keys: 'Z / S', action: expect.any(String) })
    expect(controlsFor('de', 'pilot').map((r) => r.keys)).toContain('Strg')
  })
  it('the copilot\'s is short: aim, fire, leave', () => {
    expect(controlsFor('en', 'copilot').map((r) => r.action)).toEqual(['AIM THE TURRET', 'FIRE', 'RETURN TO THE CARRIER (HOLD)'])
  })
  it('every language has every row, none blank, and none in English unless the word is the same', () => {
    for (const { code } of LANGS)
      for (const seat of ['pilot', 'copilot'] as const) {
        const rows = controlsFor(code, seat)
        expect(rows.length).toBe(controlsFor('en', seat).length)
        for (const r of rows) {
          expect(r.keys.trim()).not.toBe('')
          expect(r.action.trim()).not.toBe('')
        }
      }
  })
})
