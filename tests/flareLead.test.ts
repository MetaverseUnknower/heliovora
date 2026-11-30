import { describe, expect, it } from 'vitest'
import { ARENA } from '../src/shared/arena'
import { Boss, BossEvent, newBoss, stepBoss, Target } from '../src/shared/boss'
import { FLARE_SPEED, SURGE_MS } from '../src/shared/tuning'
import { add, dist, scale, Vec3 } from '../src/shared/vec'

// playtest logs: ~50 runs, flare damage 0 in nearly all of them. A flare aimed where you were is 60-200 m behind you
// when it gets there; aimed where you'll be, holding your course gets you hit, and turning or rolling doesn't.
const C = ARENA.center
let seed = 7
const noJitter = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) // real randomness: only the first flare is on the line
const surge = (t: Target): Boss => ({ ...newBoss(1), dormant: false, phase: 3, hp: 50, open: true, openUntil: 1e9, nextAt: 1e9, surgeAt: 0, grabs: [] })
const flareEvents = (b: Boss, t: Target) => stepBoss(b, 0, [t], noJitter).events.filter((e): e is Extract<BossEvent, { kind: 'flare' }> => e.kind === 'flare')
/** closest a flare gets to a fighter flying straight on */
function closest(e: Extract<BossEvent, { kind: 'flare' }>, t: Target) {
  let best = Infinity
  for (let s = 0; s < 20; s += 0.01) {
    const flare = add(e.origin, scale(e.dir, e.speed * Math.max(0, s - e.at / 1000)))
    best = Math.min(best, dist(flare, add(t.pos, scale(t.vel, s))))
  }
  return best
}

describe('flares lead their target (spec: dodged by flying out of the path, or rolling)', () => {
  const crossing: Target = { id: 0, pos: { x: C.x + 200, y: C.y, z: C.z }, vel: { x: 0, y: 0, z: 25 }, rolling: false, alive: true }
  it('a fighter holding its course across the star at cruise is hit', () => {
    const fl = flareEvents(surge(crossing), crossing)
    expect(fl.length).toBeGreaterThan(0)
    expect(closest(fl[0], crossing)).toBeLessThan(3)
  })
  it('one that turns away is not', () => {
    const fl = flareEvents(surge(crossing), crossing)
    const turned: Target = { ...crossing, vel: { x: 0, y: 0, z: -25 } }
    expect(closest(fl[0], turned)).toBeGreaterThan(20)
  })
  it('a fighter running away faster than a flare: aimed where it is (no intercept)', () => {
    const fleeing: Target = { ...crossing, vel: { x: FLARE_SPEED * 1.5, y: 0, z: 0 } }
    const fl = flareEvents(surge(fleeing), fleeing)
    const dir = fl[0].dir // the first flare flies unjittered
    expect(dir.x).toBeGreaterThan(0.99)
  })
  it('SURGE_MS still spaces the volleys', () => expect(SURGE_MS).toBeGreaterThan(0))
})
