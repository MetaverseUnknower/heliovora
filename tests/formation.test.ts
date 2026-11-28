import { describe, expect, it } from 'vitest'
import { ARENA } from '../src/shared/arena'
import { BAY, formationSlot, HANGAR, HANGAR_SPOTS, launchPath, LEAD, onDeck, SPAWN } from '../src/shared/formation'
import { LAUNCH_S } from '../src/shared/tuning'
import { dist } from '../src/shared/vec'

describe('formation', () => {
  it('puts slot 0 at the lead and the others behind and to the sides, 8 m apart or more', () => {
    expect(formationSlot(0, LEAD, 0)).toEqual(LEAD)
    const s = [0, 1, 2, 3].map((i) => formationSlot(i, LEAD, 0))
    for (let i = 1; i < 4; i++) expect(s[i].z).toBeLessThan(LEAD.z)
    expect(s[1].x).toBeLessThan(LEAD.x)
    expect(s[2].x).toBeGreaterThan(LEAD.x)
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) expect(dist(s[i], s[j])).toBeGreaterThanOrEqual(8)
  })
})

describe('the launch path', () => {
  for (const id of [0, 1, 2, 3])
    it(`fighter ${id}: from its hangar spot to its slot, smoothly, inside the scene`, () => {
      const a = launchPath(id, 0)
      expect(dist(a, HANGAR_SPOTS[id])).toBeLessThan(0.01)
      const b = launchPath(id, LAUNCH_S)
      expect(dist(b, formationSlot(id, LEAD, 0))).toBeLessThan(0.01)
      expect(b.yaw).toBeCloseTo(0, 0)
      let prev = a
      for (let t = 0.1; t <= LAUNCH_S + 1e-9; t += 0.1) {
        const p = launchPath(id, t)
        expect(dist(p, prev)).toBeLessThanOrEqual(3)
        expect(p.x).toBeGreaterThan(0)
        expect(p.x).toBeLessThan(ARENA.sceneMax)
        expect(p.z).toBeGreaterThan(0)
        expect(p.z).toBeLessThan(ARENA.sceneMax)
        expect(p.y).toBeGreaterThan(0)
        expect(p.y).toBeLessThan(ARENA.ceilY)
        prev = p
      }
    })
  it('passes out through the bay', () => {
    const mid = [0, 1, 2, 3].map((id) => launchPath(id, LAUNCH_S * 0.35))
    for (const p of mid) expect(p.z).toBeGreaterThan(BAY.z - 5)
  })
})

describe('onDeck', () => {
  it('is true anywhere inside the hangar, false outside it (where the stock sky shows)', () => {
    expect(onDeck(SPAWN)).toBe(true)
    expect(onDeck({ x: HANGAR.x0 + 1, y: 0.1, z: HANGAR.z1 - 1 })).toBe(true)
    expect(onDeck({ x: 6, y: 0.5, z: 6 })).toBe(false) // the avatar park, left behind by a scene reload
    expect(onDeck({ x: 256, y: 0.1, z: 120 })).toBe(false) // walked out through the bay
    expect(onDeck({ x: 256, y: 30, z: 20 })).toBe(false) // on the carrier's roof
  })
})
