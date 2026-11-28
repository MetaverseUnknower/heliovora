import { describe, expect, it } from 'vitest'
import { ARENA } from '../src/shared/arena'
import { chaseCam } from '../src/shared/camera'
import { Pose } from '../src/shared/smooth'
import { CRUISE } from '../src/shared/tuning'

const C = ARENA.center
const pose = (o: Partial<Pose> = {}): Pose => ({ x: C.x, y: C.y, z: C.z - 50, yaw: 0, pitch: 0, bank: 0, seq: 1, t: 0, ...o })

describe('chase camera', () => {
  it('starts 9 m behind and 2.5 m above, looking ahead', () => {
    const c = chaseCam(null, pose(), CRUISE, 1 / 60)
    expect(c.pos.x).toBeCloseTo(C.x)
    expect(c.pos.y).toBeCloseTo(C.y + 2.5)
    expect(c.pos.z).toBeCloseTo(C.z - 50 - 9)
    expect(c.look.z).toBeCloseTo(C.z - 50 + 20)
  })
  it('swings round behind a new heading', () => {
    let c = chaseCam(null, pose(), CRUISE, 1 / 60)
    for (let t = 0; t < 2; t += 1 / 60) c = chaseCam(c, pose({ yaw: 90 }), CRUISE, 1 / 60)
    // heading east (+x): behind is 9 m west
    expect(Math.hypot(c.pos.x - (C.x - 9), c.pos.z - (C.z - 50))).toBeLessThan(0.5)
  })
  it('stays inside the scene at the arena edge', () => {
    const c = chaseCam(null, pose({ x: 2, z: 2, y: ARENA.ceilY + 3, yaw: 45, pitch: -60 }), CRUISE, 1 / 60)
    expect(c.pos.x).toBeGreaterThanOrEqual(1)
    expect(c.pos.z).toBeGreaterThanOrEqual(1)
    expect(c.pos.y).toBeLessThanOrEqual(ARENA.ceilY + 10)
  })
})
