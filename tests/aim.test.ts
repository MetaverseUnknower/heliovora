import { describe, expect, it } from 'vitest'
import { crosshairShot, rayHit } from '../src/shared/aim'

const o = { x: 0, y: 0, z: 0 }
const fwd = { x: 0, y: 0, z: 1 }

describe('rayHit', () => {
  it('hits a sphere on the ray', () => {
    expect(rayHit(o, fwd, [{ id: 'a', c: { x: 0, y: 0, z: 50 }, r: 2 }], 100)).toBe('a')
  })
  it('misses by r + 0.1', () => {
    expect(rayHit(o, fwd, [{ id: 'a', c: { x: 2.1, y: 0, z: 50 }, r: 2 }], 100)).toBeNull()
  })
  it('takes the nearest of two', () => {
    const s = [
      { id: 'far', c: { x: 0, y: 0, z: 80 }, r: 5 },
      { id: 'near', c: { x: 0, y: 0, z: 30 }, r: 1 }
    ]
    expect(rayHit(o, fwd, s, 100)).toBe('near')
  })
  it('ignores what is out of range or behind', () => {
    expect(rayHit(o, fwd, [{ id: 'a', c: { x: 0, y: 0, z: 150 }, r: 2 }], 100)).toBeNull()
    expect(rayHit(o, fwd, [{ id: 'a', c: { x: 0, y: 0, z: -20 }, r: 2 }], 100)).toBeNull()
  })
})

describe('crosshairShot (the shot goes where the crosshair is, not along the nose)', () => {
  // a chase camera 15 m behind and 4 m above a ship at the origin facing +z, looking 24 m ahead of it
  const ship = { x: 0, y: 0, z: 0 }
  const cam = { x: 0, y: 4, z: -15 }
  const look = { x: 0, y: 0, z: 24 }
  const along = (t: number) => {
    const d = Math.hypot(0, -4, 39)
    return { x: 0, y: 4 - (4 / d) * t, z: -15 + (39 / d) * t }
  }
  it('hits a small target under the crosshair 150 m out, which a shot along the nose would miss', () => {
    const target = { id: 'core', c: along(165), r: 6 }
    expect(rayHit(ship, { x: 0, y: 0, z: 1 }, [target], 400)).toBeNull() // the old way: along the nose, it misses
    const s = crosshairShot(cam, look, ship, [target], 400)
    expect(s.hit).toBe('core')
    // the bolt leaves the ship and ends on the target's near side
    expect(Math.hypot(s.point.x - target.c.x, s.point.y - target.c.y, s.point.z - target.c.z)).toBeCloseTo(6, 0)
    // and its direction from the ship leads there
    const L = Math.hypot(s.point.x, s.point.y, s.point.z)
    expect(s.dir.x * L).toBeCloseTo(s.point.x, 3)
    expect(s.dir.y * L).toBeCloseTo(s.point.y, 3)
    expect(s.dir.z * L).toBeCloseTo(s.point.z, 3)
  })
  it('hits up close too', () => {
    const target = { id: 'core', c: along(40), r: 5 }
    expect(crosshairShot(cam, look, ship, [target], 400).hit).toBe('core')
  })
  it('reaches 380 m, and no further', () => {
    expect(crosshairShot(cam, look, ship, [{ id: 'star', c: along(15 + 370), r: 3 }], 380).hit).toBe('star')
    expect(crosshairShot(cam, look, ship, [{ id: 'star', c: along(15 + 400), r: 3 }], 380).hit).toBeNull()
  })
})
