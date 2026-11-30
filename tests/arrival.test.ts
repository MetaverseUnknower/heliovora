import { describe, expect, it } from 'vitest'
import { arrivalCard, cardLines } from '../src/shared/arrival'
import { STRINGS } from '../src/shared/i18n'

const say = (k: 'objective' | 'phoneCard') => `<${k}>`
describe('the arrival card (spec: the objective and the controls)', () => {
  it('desktop: the objective', () => expect(arrivalCard(false, say)).toBe('<objective>'))
  it("phone: the objective, then the phone's controls", () => expect(arrivalCard(true, say)).toBe('<objective>\n\n<phoneCard>'))
  it('every language has an objective naming the Heliovora (never "the Hollow")', () => {
    for (const [lang, s] of Object.entries(STRINGS)) {
      expect(s.objective.length, lang).toBeGreaterThan(10)
      expect(s.objective.toLowerCase(), lang).not.toContain('hollow')
    }
    expect(STRINGS.en.objective).toContain('Heliovora')
  })
})

describe('cardLines', () => {
  it('a short line is one line; blank lines count', () => expect(cardLines('hi\n\nthere', 400, 20)).toBe(3))
  it('a long line wraps by its width', () => expect(cardLines('x'.repeat(100), 400, 20)).toBe(3)) // 50 ems in 20 a line
  it('CJK characters are about twice as wide', () => expect(cardLines('字'.repeat(30), 400, 20)).toBe(2))
})
