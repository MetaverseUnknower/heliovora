import { describe, expect, it } from 'vitest'
import { radarBlip } from '../src/shared/radar'

const me = { x: 100, y: 50, z: 100, yaw: 0 }

describe('radar', () => {
  it('puts what is ahead at the top and what is to the right on the right', () => {
    const ahead = radarBlip(me, { x: 100, y: 50, z: 150 }, 100)
    expect(ahead.x).toBeCloseTo(0)
    expect(ahead.y).toBeCloseTo(0.5)
    const right = radarBlip(me, { x: 150, y: 50, z: 100 }, 100)
    expect(right.x).toBeCloseTo(0.5)
    expect(right.y).toBeCloseTo(0)
  })
  it('turns with my heading', () => {
    // facing east (+x): something east is straight ahead
    const b = radarBlip({ ...me, yaw: 90 }, { x: 150, y: 50, z: 100 }, 100)
    expect(b.x).toBeCloseTo(0)
    expect(b.y).toBeCloseTo(0.5)
  })
  it('pins far things to the rim, and says how far above or below', () => {
    const far = radarBlip(me, { x: 100, y: 90, z: 400 }, 100)
    expect(Math.hypot(far.x, far.y)).toBeCloseTo(1)
    expect(far.above).toBeCloseTo(0.4)
  })
})
