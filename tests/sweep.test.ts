import { describe, expect, it } from 'vitest'
import { closestApproach } from '../src/shared/sweep'

describe('closest approach of two moving things over a frame', () => {
  it('catches a flare that passes straight through between two frames', () => {
    // the fighter sits still; the flare jumps from 3 m in front to 3 m behind it in one frame
    const d = closestApproach({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 3 }, { x: 0, y: 0, z: -3 })
    expect(d).toBeCloseTo(0)
  })
  it('measures the gap when they pass apart', () => {
    const d = closestApproach({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, { x: 5, y: 0, z: 4 }, { x: 5, y: 0, z: -4 })
    expect(d).toBeCloseTo(5)
  })
  it('is the distance at the end when they only draw apart', () => {
    const d = closestApproach({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }, { x: 6, y: 0, z: 0 })
    expect(d).toBeCloseTo(2)
  })
})
