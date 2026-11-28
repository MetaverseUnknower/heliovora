import { describe, expect, it } from 'vitest'
import { rayHit } from '../src/shared/aim'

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
