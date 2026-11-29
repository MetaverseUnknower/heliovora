import { describe, expect, it } from 'vitest'
import { ARC_MAX, arcHeight, arcSpan, arcTarget } from '../src/shared/plasmaArcs'

describe('plasma arcs (playtest: "huge plasma arcs that arc out from the cracks in the dyson sphere as it breaks apart")', () => {
  it('none while the canopy is whole: asleep, or in phase 1', () => {
    expect(arcTarget({ dormant: true, phase: 1, hpFrac: 1, dying: false })).toBe(0)
    expect(arcTarget({ dormant: false, phase: 1, hpFrac: 0.8, dying: false })).toBe(0)
  })
  it('a few once it cracks, more as it breaks apart, the most as it bursts', () => {
    const p2 = arcTarget({ dormant: false, phase: 2, hpFrac: 0.6, dying: false })
    const p3 = arcTarget({ dormant: false, phase: 3, hpFrac: 0.15, dying: false })
    const burst = arcTarget({ dormant: false, phase: 3, hpFrac: 0, dying: true })
    expect(p2).toBeGreaterThanOrEqual(2)
    expect(p3).toBeGreaterThan(p2)
    expect(burst).toBeGreaterThan(p3)
    expect(burst).toBeLessThanOrEqual(ARC_MAX)
  })
  it('huge: tens of metres across, and bigger as it breaks', () => {
    expect(arcSpan(0.3, 0.5)).toBeGreaterThanOrEqual(15)
    expect(arcSpan(1, 0.5)).toBeGreaterThan(arcSpan(0.3, 0.5))
  })
  it('each one surges up, holds, and drains back down into the cracks', () => {
    expect(arcHeight(0, 5)).toBe(0)
    expect(arcHeight(0.6, 5)).toBeGreaterThan(0.5)
    expect(arcHeight(2.5, 5)).toBeGreaterThan(0.85)
    expect(arcHeight(4.8, 5)).toBeLessThan(0.3)
    expect(arcHeight(5, 5)).toBe(0)
  })
})
