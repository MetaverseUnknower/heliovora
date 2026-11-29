import { describe, expect, it } from 'vitest'
import { phoneSkyPlanes, SKY_INSET } from '../src/shared/phoneSky'

// on phones the inside of the World's box is lined with stars: everything outside it (and the explorer's sky and
// ground beyond) is hidden, so each plane must sit just inside the scene's bounds
describe('phone sky planes', () => {
  const planes = phoneSkyPlanes(1024, 330, 160)
  it('six: a floor, a ceiling and four walls', () => {
    expect(planes.length).toBe(6)
  })
  it('all inside the scene (it hides anything outside 0..1024 and 0..330)', () => {
    for (const p of planes) {
      expect(p.pos.x).toBeGreaterThan(0)
      expect(p.pos.x).toBeLessThan(1024)
      expect(p.pos.z).toBeGreaterThan(0)
      expect(p.pos.z).toBeLessThan(1024)
      expect(p.pos.y).toBeGreaterThan(0)
      expect(p.pos.y).toBeLessThan(330)
    }
  })
  it('the floor covers the ground, the ceiling the sky', () => {
    const ys = planes.map((p) => p.pos.y).sort((a, b) => a - b)
    expect(ys[0]).toBe(SKY_INSET)
    expect(ys[5]).toBe(330 - SKY_INSET)
  })
  it('tiles a 160 m starfield across each', () => {
    const floor = planes[0]
    expect(floor.repeat.u).toBeCloseTo(1024 / 160)
  })
})

describe('the floor around the carrier deck', () => {
  const hole = { x0: 466, x1: 600, z0: 2, z1: 52 }
  const planes = phoneSkyPlanes(1024, 330, 160, hole)
  const floors = planes.filter((p) => p.pos.y === SKY_INSET)
  const covers = (x: number, z: number) =>
    floors.some((p) => Math.abs(x - p.pos.x) <= p.scale.x / 2 && Math.abs(z - p.pos.z) <= p.scale.y / 2)
  it('leaves the deck open', () => {
    expect(covers(512, 10)).toBe(false) // the spawn
    expect(covers(575, 30)).toBe(false) // the museum
  })
  it('covers everything else', () => {
    for (const [x, z] of [[10, 10], [512, 1], [512, 60], [400, 30], [700, 30], [1000, 1000]]) expect(covers(x, z)).toBe(true)
  })
  it('the floor pieces cover the whole ground but the hole, once', () => {
    const area = floors.reduce((s, p) => s + p.scale.x * p.scale.y, 0)
    expect(area).toBeCloseTo(1024 * 1024 - (600 - 466) * (52 - 2))
  })
})
