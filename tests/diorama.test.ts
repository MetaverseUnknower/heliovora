import { describe, expect, it } from 'vitest'
import { dioramaRoot, PHONE_K, toView } from '../src/shared/diorama'

// phones fog everything past a short range and ignore a scene's fog settings (playtest screenshots, app v1.16.2):
// while the game holds the camera, the World is drawn shrunk round the camera, which looks the same from there but
// brings it all inside the clear range
const C = { x: 500, y: 150, z: 300 }
describe('the phone diorama', () => {
  it('leaves the camera where it is', () => {
    expect(toView(C, C, PHONE_K)).toEqual(C)
  })
  it('keeps every direction from the camera, at k times the distance', () => {
    const p = { x: 900, y: 50, z: 1000 }
    const v = toView(p, C, PHONE_K)
    const d = (a: typeof C) => Math.hypot(a.x - C.x, a.y - C.y, a.z - C.z)
    expect(d(v)).toBeCloseTo(d(p) * PHONE_K, 6)
    expect((v.x - C.x) / d(v)).toBeCloseTo((p.x - C.x) / d(p), 9)
    expect((v.y - C.y) / d(v)).toBeCloseTo((p.y - C.y) / d(p), 9)
  })
  it('the root transform does the same', () => {
    const r = dioramaRoot(C, PHONE_K)
    const p = { x: 10, y: 300, z: 20 }
    const v = toView(p, C, PHONE_K)
    expect(r.position.x + p.x * r.scale).toBeCloseTo(v.x, 9)
    expect(r.position.y + p.y * r.scale).toBeCloseTo(v.y, 9)
    expect(r.position.z + p.z * r.scale).toBeCloseTo(v.z, 9)
  })
  it('the World\'s far corner comes within 50 m, and the chase camera\'s own ship stays past the 0.1 m near clip', () => {
    expect(Math.hypot(1024, 1024, 330) * PHONE_K).toBeLessThan(50)
    expect(11 * PHONE_K).toBeGreaterThan(0.1 * 3)
  })
  it('off: identity', () => {
    expect(dioramaRoot(null, PHONE_K)).toEqual({ position: { x: 0, y: 0, z: 0 }, scale: 1 })
  })
})
