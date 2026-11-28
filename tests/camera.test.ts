import { describe, expect, it } from 'vitest'
import { ARENA } from '../src/shared/arena'
import { BACK, chaseCam, UP } from '../src/shared/camera'
import { Pose } from '../src/shared/smooth'
import { CRUISE } from '../src/shared/tuning'

const C = ARENA.center
const pose = (o: Partial<Pose> = {}): Pose => ({ x: C.x, y: C.y, z: C.z - 50, yaw: 0, pitch: 0, bank: 0, seq: 1, t: 0, ...o })

describe('chase camera', () => {
  it('starts BACK behind and UP above, looking ahead', () => {
    const c = chaseCam(null, pose(), CRUISE, 1 / 60)
    expect(c.pos.x).toBeCloseTo(C.x)
    expect(c.pos.y).toBeCloseTo(C.y + UP)
    expect(c.pos.z).toBeCloseTo(C.z - 50 - BACK)
    expect(c.look.z).toBeGreaterThan(C.z - 50)
  })
  it('swings round behind a new heading', () => {
    let c = chaseCam(null, pose(), CRUISE, 1 / 60)
    for (let t = 0; t < 2; t += 1 / 60) c = chaseCam(c, pose({ yaw: 90 }), CRUISE, 1 / 60)
    // heading east (+x): behind is BACK metres west
    expect(Math.hypot(c.pos.x - (C.x - BACK), c.pos.z - (C.z - 50))).toBeLessThan(0.5)
  })
  it('rides above the ship\'s own roof and rolls with it (six degrees of freedom)', () => {
    // banked 90° right: its roof faces east, so the camera sits UP metres east of it, and its up is east too
    let c = chaseCam(null, pose({ bank: 90 }), CRUISE, 1 / 60)
    for (let t = 0; t < 2; t += 1 / 60) c = chaseCam(c, pose({ bank: 90 }), CRUISE, 1 / 60)
    expect(c.pos.x - C.x).toBeCloseTo(UP, 1)
    expect(c.pos.y).toBeCloseTo(C.y, 1)
    expect(c.up.x).toBeCloseTo(1, 1)
  })
  it('stays inside the scene at the arena edge', () => {
    const c = chaseCam(null, pose({ x: 2, z: 2, y: ARENA.ceilY + 3, yaw: 45, pitch: -60 }), CRUISE, 1 / 60)
    expect(c.pos.x).toBeGreaterThanOrEqual(1)
    expect(c.pos.z).toBeGreaterThanOrEqual(1)
    expect(c.pos.y).toBeLessThanOrEqual(ARENA.ceilY + 10)
  })
})
