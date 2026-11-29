import { describe, expect, it } from 'vitest'
import { fighterTraits } from '../src/shared/fighterTraits'
import { BOOST, CRUISE, FIRE_INTERVAL, MAX_HITS_PER_S, VMAX } from '../src/shared/tuning'

describe('each fighter has a quiet trait (playtest: "the center one is the fastest and has the most boost. the two closest to the center have faster guns, and the outer two have stronger shields")', () => {
  const t = [0, 1, 2, 3, 4].map(fighterTraits)
  it('the centre one is the fastest, with the most boost, and still under the speed limit', () => {
    for (const i of [0, 1, 3, 4]) {
      expect(t[2].cruise).toBeGreaterThan(t[i].cruise)
      expect(t[2].boostSpeed).toBeGreaterThan(t[i].boostSpeed)
      expect(t[2].tank).toBeGreaterThan(t[i].tank)
    }
    expect(BOOST * t[2].boostSpeed).toBeLessThanOrEqual(VMAX)
    expect(CRUISE * t[2].cruise).toBeLessThan(BOOST)
  })
  it('the two beside it fire faster, never past what the server counts', () => {
    for (const i of [1, 3]) for (const j of [0, 2, 4]) expect(t[i].fireInterval).toBeLessThan(t[j].fireInterval)
    for (const x of t) expect(1 / x.fireInterval).toBeLessThanOrEqual(MAX_HITS_PER_S)
    expect(t[0].fireInterval).toBe(FIRE_INTERVAL)
  })
  it('the outer two take less damage', () => {
    for (const i of [0, 4]) for (const j of [1, 2, 3]) expect(t[i].armor).toBeLessThan(t[j].armor)
    expect(t[2].armor).toBe(1)
  })
})

import { newFlight, stepFlight } from '../src/shared/flight'
import { newFire, stepFire } from '../src/shared/fire'

describe('the traits take effect', () => {
  // straight out from the scene's south edge toward the star, short of it (a boost covers 110+ m/s)
  const fly = (traits?: { cruise: number; boostSpeed: number; tank: number }, boost = false) => {
    let f = newFlight({ x: 768, y: 165, z: 100 }, 0, 0)
    for (let k = 0; k < (boost ? 200 : 400); k++)
      f = stepFlight(f, { yaw: 0, pitch: 0, roll: 0, thrust: 1, lift: 0, strafe: 0, boost, dodge: null, uTurn: false }, { gravity: 0, steer: 1, drag: { x: 0, y: 0, z: 0 }, traits }, 1 / 60)
    return Math.hypot(f.vel.x, f.vel.y, f.vel.z)
  }
  it('the centre fighter cruises and boosts faster', () => {
    const c = fighterTraits(2)
    expect(fly(c)).toBeGreaterThan(fly() * 1.05)
    expect(fly(c, true)).toBeGreaterThan(fly(undefined, true) * 1.05)
  })
  it('the faster guns shoot more often, held', () => {
    const shots = (interval?: number) => {
      let s = newFire()
      let n = 0
      for (let k = 0; k < 600; k++) {
        const r = stepFire(s, k === 0, true, 1 / 60, interval)
        s = r.state
        if (r.shoot) n++
      }
      return n
    }
    // 0.12 s is 8 frames at 60 fps (0.133 s), against 9 (0.15 s)
    expect(shots(fighterTraits(1).fireInterval)).toBeGreaterThan(shots() * 1.1)
  })
})
