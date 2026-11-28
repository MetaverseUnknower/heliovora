import { describe, expect, it } from 'vitest'
import { aimAssist, ASSIST_CONE_DEG, ASSIST_MAX } from '../src/shared/assist'

const fwd = { x: 0, y: 0, z: 1 }
const up = { x: 0, y: 1, z: 0 }
const dir = (yawDeg: number, pitchDeg: number) => {
  const y = (yawDeg * Math.PI) / 180, p = (pitchDeg * Math.PI) / 180
  return { x: Math.sin(y) * Math.cos(p), y: Math.sin(p), z: Math.cos(y) * Math.cos(p) }
}

describe('aimAssist (phones: pull the aim gently onto the open rift)', () => {
  it('nudges toward a target a few degrees off: right is +yaw, above is +pitch', () => {
    const a = aimAssist(fwd, up, dir(5, 0))
    expect(a.yaw).toBeGreaterThan(0)
    expect(Math.abs(a.pitch)).toBeLessThan(0.01)
    expect(aimAssist(fwd, up, dir(0, 4)).pitch).toBeGreaterThan(0)
    expect(aimAssist(fwd, up, dir(-4, 0)).yaw).toBeLessThan(0)
  })
  it('never more than ASSIST_MAX of the stick, so the thumb always wins', () => {
    const a = aimAssist(fwd, up, dir(ASSIST_CONE_DEG - 0.5, ASSIST_CONE_DEG / 2))
    expect(Math.abs(a.yaw)).toBeLessThanOrEqual(ASSIST_MAX)
    expect(Math.abs(a.pitch)).toBeLessThanOrEqual(ASSIST_MAX)
  })
  it('does nothing outside its cone, behind you, or when already on target', () => {
    expect(aimAssist(fwd, up, dir(ASSIST_CONE_DEG + 2, 0))).toEqual({ yaw: 0, pitch: 0 })
    expect(aimAssist(fwd, up, dir(180, 0))).toEqual({ yaw: 0, pitch: 0 })
    const on = aimAssist(fwd, up, dir(0, 0))
    expect(Math.abs(on.yaw) + Math.abs(on.pitch)).toBeLessThan(1e-9)
  })
  it('works in the ship\'s own frame: rolled 90° right, a target "above" the nose is to the world\'s east', () => {
    const rolledUp = { x: 1, y: 0, z: 0 } // roof facing east
    expect(aimAssist(fwd, rolledUp, dir(4, 0)).pitch).toBeGreaterThan(0)
  })
})
