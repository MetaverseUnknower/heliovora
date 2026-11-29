import { describe, expect, it } from 'vitest'
import { clampTurret , turretAim, TURRET_PITCH } from '../src/shared/turret'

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

describe('the turret aims in the world, not with the ship (playtest: "copilot is pretty much unplayable because your cursor is moving relative to the ship")', () => {
  it('holds its aim while the pilot turns under it', () => {
    let s = turretAim({ yaw: 30, pitch: 20 }, 0, 0, 0, 0)
    expect(s.yaw).toBe(30)
    s = turretAim(s, 50, 0, 0, 0) // the ship swings 50 degrees right
    expect(s.yaw).toBeCloseTo(30, 6) // the aim stays where it was
    expect(s.yawRel).toBeCloseTo(-20, 6) // the turret turns back to keep it there
    s = turretAim(s, 190, 0, 0, 0) // and right round
    expect(s.yaw).toBeCloseTo(30, 6)
    expect(s.yawRel).toBeCloseTo(-160, 6)
  })
  it('the mouse moves the aim itself', () => {
    const s = turretAim({ yaw: 30, pitch: 20 }, 50, 0, 10, 5)
    expect(s.yaw).toBeCloseTo(40, 6)
    expect(s.pitch).toBeCloseTo(25, 6)
  })
  it('only its reach over the ship can push the aim: below the deck it stops at the turret\'s lowest', () => {
    const s = turretAim({ yaw: 0, pitch: 0 }, 0, 30, 0, 0) // the ship pitches up 30: aiming level is 30 below its deck
    expect(s.pitch - 30).toBeCloseTo(TURRET_PITCH.min, 6)
  })
})
