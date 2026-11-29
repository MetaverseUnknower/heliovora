import { describe, expect, it } from 'vitest'
import { ARENA } from '../src/shared/arena'
import { riftShot } from '../src/shared/riftCut'
import { RIFT_CUT_MS } from '../src/shared/tuning'
import { dist } from '../src/shared/vec'

const C = ARENA.center
const R = ARENA.starR
describe('the rift kamikaze cutscene\'s camera', () => {
  for (const dir of [{ x: 0, y: 0, z: -1 }, { x: 0, y: 1, z: 0 }, { x: 0.6, y: -0.8, z: 0 }]) {
    const at = { x: C.x + dir.x * R, y: C.y + dir.y * R, z: C.z + dir.z * R }
    it(`opens on the impact and never goes inside the star or its corona (rift toward ${JSON.stringify(dir)})`, () => {
      expect(riftShot(at, 0).look).toEqual(at)
      for (let ms = 0; ms <= RIFT_CUT_MS; ms += 100) {
        const s = riftShot(at, ms / 1000)
        expect(dist(s.pos, C)).toBeGreaterThan(ARENA.coronaR + 5)
        expect(Number.isFinite(s.pos.x + s.pos.y + s.pos.z)).toBe(true)
      }
    })
  }
  it('draws back as it goes, to take in the whole star', () => {
    const at = { x: C.x, y: C.y, z: C.z - R }
    expect(dist(riftShot(at, RIFT_CUT_MS / 1000).pos, C)).toBeGreaterThan(dist(riftShot(at, 0.5).pos, C) * 1.5)
  })
})
