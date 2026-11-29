import { describe, expect, it } from 'vitest'
import { RETURN_S } from '../src/shared/carrier'
import { victory, VICTORY_S } from '../src/shared/victory'

describe('the victory (playtest: "the entire structure falling away and then the sun prominences calming down as the normal star grows into its former size")', () => {
  it('the structure falls away first, and is gone before the prominences have calmed', () => {
    expect(victory(0).fall).toBe(0)
    expect(victory(1.5).fall).toBeGreaterThan(0.2)
    expect(victory(3.6).fall).toBe(1)
    expect(victory(3.6).canopyGone).toBe(true)
    expect(victory(3.6).arcs).toBeGreaterThan(0.5)
  })
  it('the prominences rage, then calm to nothing', () => {
    expect(victory(1).arcs).toBe(1)
    expect(victory(4.5).arcs).toBeLessThan(victory(3).arcs)
    expect(victory(7.2).arcs).toBe(0)
  })
  it('the star grows back to its full size, smoothly, as they calm', () => {
    expect(victory(0).star).toBeCloseTo(0.92)
    let prev = 0
    for (let t = 0; t <= 9; t += 0.25) {
      expect(victory(t).star).toBeGreaterThanOrEqual(prev)
      prev = victory(t).star
    }
    expect(victory(8).star).toBeCloseTo(1.1)
  })
  it('all over before the carrier comes back', () => {
    expect(VICTORY_S).toBeLessThanOrEqual(RETURN_S)
  })
})
