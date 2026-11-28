import { describe, expect, it } from 'vitest'
import { glareFrom, GLARE_MAX } from '../src/shared/glare'

describe('glareFrom (playtest: the whole fight washed out grey whenever you faced the star)', () => {
  it('none in phase 1, however weak, and none looking away', () => {
    expect(glareFrom(1, 0.3, 1)).toBe(0)
    expect(glareFrom(0.5, 0.9, 3)).toBeLessThan(0.01) // 60° off the star
  })
  it('a little once the cracks open, more as it weakens, never past GLARE_MAX', () => {
    expect(GLARE_MAX).toBeLessThanOrEqual(0.2)
    const p2 = glareFrom(1, 0.5, 2)
    const p3 = glareFrom(1, 0.9, 3)
    expect(p2).toBeGreaterThan(0)
    expect(p3).toBeGreaterThan(p2)
    expect(p3).toBeLessThanOrEqual(GLARE_MAX)
  })
  it('at half health, staring straight at it, it is far below the old wash (0.85 × weakness)', () => {
    expect(glareFrom(1, 0.5, 2)).toBeLessThan(0.85 * 0.5 * 0.25)
  })
})
