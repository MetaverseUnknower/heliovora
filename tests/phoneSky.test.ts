import { describe, expect, it } from 'vitest'
import { phoneSkyPlanes, PHONE_SKY_TOP, PIECE_M, SKY_INSET } from '../src/shared/phoneSky'

// on phones the inside of the World's box is lined with stars; an older phone explorer caps a World at 240 m and hides
// any mesh that crosses its bounds whole (playtest: only the floor showed), so every piece stays inside and small
const top = PHONE_SKY_TOP
const half = (p: { rot: { x: number; y: number } }, s: { x: number; y: number }) =>
  p.rot.x === 90 ? { x: s.x / 2, y: 0, z: s.y / 2 } : Math.abs(p.rot.y) === 90 ? { x: 0, y: s.y / 2, z: s.x / 2 } : { x: s.x / 2, y: s.y / 2, z: 0 }
const extent = (p: ReturnType<typeof phoneSkyPlanes>[number]) => {
  const h = half(p, p.scale)
  return { x0: p.pos.x - h.x, x1: p.pos.x + h.x, y0: p.pos.y - h.y, y1: p.pos.y + h.y, z0: p.pos.z - h.z, z1: p.pos.z + h.z }
}
const area = (ps: ReturnType<typeof phoneSkyPlanes>) => ps.reduce((s, p) => s + p.scale.x * p.scale.y, 0)

describe('phone sky pieces', () => {
  const planes = phoneSkyPlanes(1024, top, 160)
  it('stay inside the scene', () => {
    for (const p of planes) {
      const e = extent(p)
      expect(e.y0).toBeGreaterThanOrEqual(0)
      expect(e.y1).toBeLessThanOrEqual(top + 1e-6)
      expect(e.x0).toBeGreaterThanOrEqual(0)
      expect(e.x1).toBeLessThanOrEqual(1024)
      expect(e.z0).toBeGreaterThanOrEqual(0)
      expect(e.z1).toBeLessThanOrEqual(1024)
    }
  })
  it('none bigger than PIECE_M', () => {
    for (const p of planes) {
      expect(p.scale.x).toBeLessThanOrEqual(PIECE_M + 1e-6)
      expect(p.scale.y).toBeLessThanOrEqual(PIECE_M + 1e-6)
    }
  })
  it('cover the floor, the ceiling and four walls completely', () => {
    expect(area(planes)).toBeCloseTo(2 * 1024 * 1024 + 4 * 1024 * top, 3)
    const ys = planes.map((p) => p.pos.y)
    expect(Math.min(...ys)).toBe(SKY_INSET)
    expect(Math.max(...ys)).toBe(top - SKY_INSET)
  })
})

describe('the floor around the carrier deck', () => {
  const hole = { x0: 466, x1: 600, z0: 2, z1: 52 }
  const floors = phoneSkyPlanes(1024, top, 160, hole).filter((p) => p.pos.y === SKY_INSET)
  const covers = (x: number, z: number) =>
    floors.some((p) => Math.abs(x - p.pos.x) <= p.scale.x / 2 && Math.abs(z - p.pos.z) <= p.scale.y / 2)
  it('leaves the deck open', () => {
    expect(covers(512, 10)).toBe(false)
    expect(covers(575, 30)).toBe(false)
  })
  it('covers everything else, once', () => {
    for (const [x, z] of [[10, 10], [512, 1], [512, 60], [400, 30], [700, 30], [1000, 1000]]) expect(covers(x, z)).toBe(true)
    expect(area(floors)).toBeCloseTo(1024 * 1024 - (600 - 466) * (52 - 2), 3)
  })
})

describe('the bay backdrop', () => {
  it('covers the bay as seen from the back of the deck', async () => {
    const { BAY_BACKDROP } = await import('../src/shared/phoneSky')
    // the opening's far corners (x 482 / 542, up to 12 m, at z 48) seen from z 10, 1.6 m up, reach the backdrop's plane at
    const eye = { x: 512, y: 1.6, z: 10 }
    const t = (BAY_BACKDROP.pos.z - eye.z) / (48 - eye.z)
    const hx = 30 * t, top = eye.y + (12 - eye.y) * t
    expect(BAY_BACKDROP.scale.x / 2).toBeGreaterThan(hx)
    expect(BAY_BACKDROP.pos.y + BAY_BACKDROP.scale.y / 2).toBeGreaterThan(top)
    expect(BAY_BACKDROP.pos.y - BAY_BACKDROP.scale.y / 2).toBeLessThanOrEqual(0)
  })
})
