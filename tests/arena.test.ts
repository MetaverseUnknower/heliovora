import { describe, expect, it } from 'vitest'
import { arenaFor } from '../src/shared/arena'

const limit = (side: number) => Math.log2(side * side + 1) * 20

describe('arenaFor', () => {
  it('fits a 16×16 world', () => {
    const a = arenaFor(16)
    expect(a.center.x).toBe(128)
    expect(a.center.z).toBe(128)
    expect(a.radius).toBeLessThanOrEqual(128 - 12)
    expect(a.ceilY).toBeLessThanOrEqual(limit(16) - 10)
    expect(a.floorY).toBeGreaterThanOrEqual(10)
    expect(a.center.y).toBeCloseTo((a.floorY + a.ceilY) / 2)
    expect(a.starR).toBeLessThanOrEqual(a.radius / 5)
    expect(a.coronaR).toBeCloseTo(a.starR * 1.35)
    expect(a.sceneMax).toBe(256)
  })
  it('grows with a bigger world and keeps under its height limit', () => {
    const a = arenaFor(16)
    const b = arenaFor(32)
    expect(b.radius).toBeGreaterThan(a.radius)
    expect(b.ceilY).toBeLessThanOrEqual(limit(32) - 10)
  })
})
