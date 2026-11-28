import { describe, expect, it } from 'vitest'
import { clampTurret } from '../src/shared/turret'

describe('the copilot turret', () => {
  it('covers the upper half: pitch −10…85', () => {
    expect(clampTurret(0, 120).pitch).toBe(85)
    expect(clampTurret(0, -40).pitch).toBe(-10)
    expect(clampTurret(0, 30).pitch).toBe(30)
  })
  it('turns all the way round, wrapping yaw into −180…180', () => {
    expect(clampTurret(190, 0).yawRel).toBeCloseTo(-170)
    expect(clampTurret(-200, 0).yawRel).toBeCloseTo(160)
    expect(clampTurret(45, 0).yawRel).toBeCloseTo(45)
  })
})
