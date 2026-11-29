import { describe, expect, it } from 'vitest'
import { ARENA, arenaFor, WORLD_HEIGHT } from '../src/shared/arena'

// a World's height limit is fixed (unity-explorer FIXED_SCENE_HEIGHT), whatever its size
const limit = (_side: number) => WORLD_HEIGHT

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
  it('doubles the room at 64×64 parcels but keeps the star and the garden world their size', () => {
    const a = arenaFor(32)
    const b = arenaFor(64)
    expect(b.radius).toBeGreaterThanOrEqual(a.radius * 2)
    expect(b.ceilY).toBeLessThanOrEqual(limit(64) - 10)
    expect(b.starR).toBe(a.starR)
    expect(b.starR).toBe(41)
  })
})

describe('the garden world', () => {
  it('hangs beyond the arena, where no one can fly, but inside the scene and under its height limit', async () => {
    const { PLANET, ARENA } = await import('../src/shared/arena')
    const d = Math.hypot(PLANET.c.x - ARENA.center.x, PLANET.c.y - ARENA.center.y, PLANET.c.z - ARENA.center.z)
    expect(d - PLANET.r).toBeGreaterThan(ARENA.radius + 6 + 10) // the flight boundary is radius + 6
    for (const v of [PLANET.c.x, PLANET.c.z]) {
      expect(v - PLANET.r).toBeGreaterThan(0)
      expect(v + PLANET.r).toBeLessThan(ARENA.sceneMax)
    }
    expect(PLANET.c.y + PLANET.r).toBeLessThan(ARENA.ceilY + 10)
    expect(PLANET.c.y - PLANET.r).toBeGreaterThan(0)
  })
})

describe('the arena uses a World\'s height (playtest: "a vertical limitation on flight that does not match the horizontal area")', () => {
  it('flies up to 10 m under the World ceiling (330 m), not the Genesis City one (263 m for this many parcels)', () => {
    expect(ARENA.ceilY).toBe(WORLD_HEIGHT - 10)
    expect(ARENA.ceilY).toBeGreaterThan(Math.log2(ARENA.sceneMax / 16 * (ARENA.sceneMax / 16) + 1) * 20)
  })
})
