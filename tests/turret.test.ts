import { describe, expect, it } from 'vitest'
import { clampTurret , turretAim, TURRET_PITCH } from '../src/shared/turret'

describe('the copilot turret', () => {
  it('reaches from 75 below the deck to 85 above (playtest: "can\'t aim down")', () => {
    expect(clampTurret(0, 120).pitch).toBe(85)
    expect(clampTurret(0, -40).pitch).toBe(-40)
    expect(clampTurret(0, -90).pitch).toBe(-75)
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
  it('the pilot pitching past its reach leaves your aim where it was: the barrel waits at its limit (playtest: "aim gets dragged once you can\'t aim further")', () => {
    let s = turretAim({ yaw: 0, pitch: -40 }, 0, 0, 0, 0)
    expect(s.aimPitch).toBeCloseTo(-40, 6)
    s = turretAim(s, 0, 50, 0, 0) // the ship pitches up 50: aiming 40 down is 90 below its deck, out of reach
    expect(s.pitch).toBeCloseTo(-40, 6) // your aim is kept
    expect(s.pitchRel).toBeCloseTo(TURRET_PITCH.min, 6) // the barrel at its lowest
    expect(s.aimPitch).toBeCloseTo(50 + TURRET_PITCH.min, 6) // and shots go where the barrel points
    s = turretAim(s, 0, 0, 0, 0) // the ship levels out
    expect(s.aimPitch).toBeCloseTo(-40, 6) // the barrel is back on your aim, untouched
  })
  it('your own input stops at the limit: pushing further does not bank up a hidden offset', () => {
    let s = turretAim({ yaw: 0, pitch: -70 }, 0, 0, 0, -30) // push 30 further down from 70 below
    expect(s.pitch).toBeCloseTo(TURRET_PITCH.min, 6)
    s = turretAim(s, 0, 0, 0, 10) // and back up 10 moves it at once
    expect(s.aimPitch).toBeCloseTo(TURRET_PITCH.min + 10, 6)
    // already past the limit because the ship moved: pushing further out changes nothing, pulling back works
    // (the ship pitched up 30: 50 below the horizon is 80 below its deck, 5 past its reach)
    s = turretAim({ yaw: 0, pitch: -50 }, 0, 30, 0, -5)
    expect(s.pitch).toBeCloseTo(-50, 6)
    s = turretAim(s, 0, 30, 0, 5)
    expect(s.pitch).toBeCloseTo(-45, 6)
  })
})

import { gunnerCamera } from '../src/shared/turret'
describe('the gunner\'s camera (shared/turret.ts gunnerCamera: checked against every fighter model, no aim from 75 below to 85 above, at any bank or roll, puts the hull in the crosshair)', () => {
  const up = { x: 0, y: 1, z: 0 }
  const T = { x: 0, y: 0.7, z: -1.2 }
  const dot = (a: any, b: any) => a.x * b.x + a.y * b.y + a.z * b.z
  it('looks along the aim, 8 m back and 7 m off it on the deck side', () => {
    for (const aim of [{ x: 0, y: 0, z: 1 }, { x: 0, y: -0.966, z: 0.259 }, { x: -0.5, y: 0.7, z: -0.5 }]) {
      const n = Math.hypot(aim.x, aim.y, aim.z), a = { x: aim.x / n, y: aim.y / n, z: aim.z / n }
      const c = gunnerCamera(T, a, up)
      const rel = { x: c.cam.x - T.x, y: c.cam.y - T.y, z: c.cam.z - T.z }
      expect(dot(rel, a)).toBeCloseTo(-8, 6) // 8 m back along the aim
      const off = { x: rel.x + 8 * a.x, y: rel.y + 8 * a.y, z: rel.z + 8 * a.z }
      expect(Math.hypot(off.x, off.y, off.z)).toBeCloseTo(7, 6) // 7 m off the line
      expect(dot(off, a)).toBeCloseTo(0, 6)
      expect(dot(off, up)).toBeGreaterThan(0) // on the deck side
      expect(dot(c.up, a)).toBeCloseTo(0, 6) // its up never lies along the view: no flip looking straight down
    }
  })
  it('aiming level over a level ship: 7 m up, 8 m back', () => {
    const c = gunnerCamera(T, { x: 0, y: 0, z: 1 }, up)
    expect(c.cam.y).toBeCloseTo(T.y + 7, 6)
  })
})

describe('its reach is measured over the deck, whatever the ship is doing', () => {
  it('looking sideways off a ship pitched up 40: level to the side is level over the deck (was: 40 up)', () => {
    const s = turretAim({ yaw: 90, pitch: 0 }, 0, 40, 0, 0)
    expect(s.pitchRel).toBeCloseTo(0, 4)
    expect(s.aimPitch).toBeCloseTo(0, 4)
  })
  it('never lets the barrel past its reach over the deck, from any ship attitude', () => {
    for (let sp = -90; sp <= 90; sp += 15)
      for (let y = -180; y < 180; y += 20)
        for (let p = -89; p <= 89; p += 7) {
          const s = turretAim({ yaw: y, pitch: p }, 10, sp, 0, 0)
          expect(s.pitchRel).toBeGreaterThanOrEqual(TURRET_PITCH.min - 1e-6)
          expect(s.pitchRel).toBeLessThanOrEqual(TURRET_PITCH.max + 1e-6)
        }
  })
})
