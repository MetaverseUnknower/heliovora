// Six-degree-of-freedom flight with momentum and the star's gravity (playtest, Nov 28: "slingshot around the star
// using its gravity, point the ship using the mouse, A and D as rotation, W and S as acceleration and reverse, Shift
// as down and Space as up").
import { describe, expect, it } from 'vitest'
import { ARENA, PLANET } from '../src/shared/arena'
import {
  basisOf, boundary, eulerOf, touchesStar, Flight, FlightEnv, FlightInput, gravityAt, newFlight, rolling, stepFlight
} from '../src/shared/flight'
import {
  BOOST, BOOST_THRUST, CRUISE, DODGE_IMPULSE, DRAG, GRAV_CAP, GRAV_INHALE_CAP, ROLL_RATE, ROLL_TIME, THRUST, TURN_RATE, UTURN_TIME
} from '../src/shared/tuning'
import { add, dist, dot, len, norm, scale, sub } from '../src/shared/vec'
import { insideHull } from '../src/shared/carrier'

const DT = 1 / 60
const none: FlightInput = { yaw: 0, pitch: 0, roll: 0, thrust: 0, lift: 0, strafe: 0, boost: false, dodge: null, uTurn: false }
const space: FlightEnv = { gravity: 0, steer: 1, drag: { x: 0, y: 0, z: 0 } } // no star: pure handling
const real: FlightEnv = { ...space, gravity: 1 }
const C = ARENA.center
// a spot well inside the arena, clear of the star, heading north (+z)
const start = (speed = 30) => newFlight({ x: C.x - 150, y: C.y, z: C.z - 250 }, 0, speed)

function fly(f: Flight, s: number, i: Partial<FlightInput> = {}, env: FlightEnv = space, each?: (f: Flight) => void) {
  for (let t = 0; t < s - 1e-9; t += DT) {
    f = stepFlight(f, { ...none, ...i }, env, DT)
    each?.(f)
  }
  return f
}
const angle = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) =>
  (Math.acos(Math.max(-1, Math.min(1, dot(norm(a), norm(b))))) * 180) / Math.PI

describe('handling', () => {
  it('coasts on its momentum: no input keeps its line, drag slowly bleeds the speed', () => {
    const f = fly(start(30), 2)
    expect(f.vel.x).toBeCloseTo(0, 3)
    expect(f.vel.z).toBeGreaterThan(0)
    expect(f.speed).toBeCloseTo(30 * Math.exp(-DRAG * 2), 0)
  })
  it('W thrusts it up to CRUISE in a few seconds and holds it there (a governor), S thrusts it backwards', () => {
    expect(fly(start(0), 2, { thrust: 1 }).speed).toBeCloseTo(THRUST * 2, -1)
    const f = fly(start(0), 8, { thrust: 1 })
    expect(f.speed).toBeGreaterThan(CRUISE - 2)
    expect(f.speed).toBeLessThan(CRUISE + 1)
    const back = fly(start(0), 4, { thrust: -1 })
    expect(back.vel.z).toBeLessThan(-10) // facing north, moving south
    expect(back.fwd.z).toBeCloseTo(1, 5) // still facing north
  })
  it('boost adds BOOST_THRUST and lifts the governor to BOOST while the tank lasts', () => {
    const f = fly(start(0), 3.5, { thrust: 1, boost: true })
    expect(f.speed).toBeGreaterThan(CRUISE + 60) // a lot more boost (playtest)
    expect(f.speed).toBeLessThan(BOOST + 1)
  })
  it('D strafes along the ship\'s own right, A along its left (six degrees of freedom)', () => {
    expect(fly(start(0), 1, { strafe: 1 }).vel.x).toBeGreaterThan(5) // facing north: right is east
    expect(fly(start(0), 1, { strafe: -1 }).vel.x).toBeLessThan(-5)
    const rolled = fly(start(0), 90 / ROLL_RATE, { roll: 1 }) // roof to the east: its right is down
    expect(fly(rolled, 1, { strafe: 1 }).vel.y).toBeLessThan(-5)
  })
  it('Space thrusts along the ship\'s own up, Shift along its down', () => {
    expect(fly(start(0), 1, { lift: 1 }).vel.y).toBeGreaterThan(5)
    expect(fly(start(0), 1, { lift: -1 }).vel.y).toBeLessThan(-5)
  })
  it('the mouse yaws the nose at up to TURN_RATE, a fifth of that while held, without changing the velocity at once', () => {
    const f = fly(start(), 0.5, { yaw: 1 })
    expect(f.yaw).toBeCloseTo(TURN_RATE * 0.5, 0)
    expect(fly(start(), 0.5, { yaw: 1 }, { ...space, steer: 0.2 }).yaw).toBeCloseTo(TURN_RATE * 0.1, 0)
    expect(f.vel.x).toBeCloseTo(0, 3) // momentum: pointing isn't moving
  })
  it('pitches the nose up and over, all the way round (no pitch limit in space)', () => {
    const f = fly(start(), 180 / TURN_RATE, { pitch: 1 })
    expect(f.fwd.z).toBeCloseTo(-1, 2) // half a loop: facing south
    expect(f.up.y).toBeCloseTo(-1, 2) // upside down
  })
  it('A / D roll it round its nose, and then the mouse turns it about its own axes', () => {
    const rolled = fly(start(), 90 / ROLL_RATE, { roll: 1 }) // right wing down, a quarter turn
    expect(rolled.bank).toBeCloseTo(90, 0)
    expect(rolled.up.x).toBeCloseTo(1, 2) // its top faces east now
    const f = fly(rolled, 0.5, { yaw: 1 }) // "yaw right" about its own up (east) swings the nose down
    expect(f.fwd.y).toBeLessThan(-0.5)
  })
  it('reports yaw, pitch and bank that rebuild its exact orientation', () => {
    for (const [y, p, b] of [[0, 0, 0], [37, 20, -50], [200, -60, 120], [300, 75, 10]]) {
      const { fwd, up } = basisOf(y, p, b)
      const e = eulerOf(fwd, up)
      const back = basisOf(e.yaw, e.pitch, e.bank)
      expect(dist(back.fwd, fwd)).toBeLessThan(1e-6)
      expect(dist(back.up, up)).toBeLessThan(1e-6)
    }
  })
  it('dodges: a sideways kick along its right and a roll, then the cooldown', () => {
    const f0 = start(0)
    const d = stepFlight(f0, { ...none, dodge: 'right' }, space, DT)
    expect(rolling(d)).toBe(true)
    expect(d.vel.x).toBeCloseTo(DODGE_IMPULSE, 0)
    const after = fly(d, ROLL_TIME)
    expect(rolling(after)).toBe(false)
    expect(rolling(stepFlight(after, { ...none, dodge: 'left' }, space, DT))).toBe(false)
  })
  it('U-turn flips the nose 180° in UTURN_TIME and keeps its momentum: flip, then burn', () => {
    const f0 = start(30)
    const f = fly(stepFlight(f0, { ...none, uTurn: true }, space, DT), UTURN_TIME) // one press
    expect(f.fwd.z).toBeCloseTo(-1, 2)
    expect(f.vel.z).toBeGreaterThan(20) // still drifting north
    expect(fly(f, 3, { thrust: 1 }).vel.z).toBeLessThan(f.vel.z - 25) // the burn brakes it
  })
  it('it is a cobra turn (playtest): the nose pulls up and over, then a half roll brings you right side up', () => {
    const f0 = start(30)
    let f = stepFlight(f0, { ...none, uTurn: true }, space, DT)
    f = fly(f, UTURN_TIME * 0.25)
    expect(f.fwd.y).toBeGreaterThan(0.6) // a quarter in: climbing, not turning flat
    f = fly(f, UTURN_TIME * 0.27)
    expect(f.up.y).toBeLessThan(-0.6) // over the top: upside down, heading back
    f = fly(f, UTURN_TIME * 0.5)
    expect(f.fwd.z).toBeCloseTo(-1, 2)
    expect(f.up.y).toBeCloseTo(1, 2) // the roll has set it right side up
  })
})

describe('the star\'s gravity', () => {
  it('pulls toward the star, harder nearer, capped; the inhale triples it, still under a boost', () => {
    const at = (r: number) => ({ x: C.x - r, y: C.y, z: C.z })
    const g200 = gravityAt(at(200), 1)
    expect(g200.x).toBeGreaterThan(0) // toward the star
    expect(len(gravityAt(at(150), 1))).toBeGreaterThan(len(gravityAt(at(300), 1)) * 3.5)
    expect(len(gravityAt(at(45), 1))).toBeCloseTo(GRAV_CAP, 5)
    expect(len(gravityAt(at(45), 3))).toBeCloseTo(GRAV_INHALE_CAP, 5)
    expect(GRAV_INHALE_CAP).toBeLessThan(THRUST + BOOST_THRUST)
    expect(GRAV_CAP).toBeLessThan(THRUST) // cruise thrust can always climb out, if slowly
  })
  it('slingshots: a fast pass bends round the star and comes out faster than it went in', () => {
    // flying north at cruise, aimed to pass 90 m east of the star
    const pass = (env: FlightEnv) => {
      let f = newFlight({ x: C.x + 90, y: C.y, z: C.z - 220 }, 0, CRUISE)
      let top = 0
      let closest = Infinity
      f = fly(f, 9, { thrust: 1 }, env, (g) => {
        top = Math.max(top, g.speed)
        closest = Math.min(closest, dist(g.pos, C))
      })
      return { f, top, closest }
    }
    const s = pass(real)
    expect(s.top).toBeGreaterThan(pass(space).top + 9) // it fell in, faster than its engines alone
    expect(angle({ x: 0, y: 0, z: 1 }, s.f.vel)).toBeGreaterThan(20) // and its path bent round the star
    expect(s.closest).toBeGreaterThan(ARENA.starR) // past it, not into it
  })
  it('deep in the well, cruise climbs out slowly and a boost quickly (playtest: the corona was a trap)', () => {
    const out = (boost: boolean) => {
      const f = newFlight({ x: C.x, y: C.y, z: C.z - ARENA.coronaR - 5 }, 180, 0) // facing away from the star
      return dist(fly(f, 3, { thrust: 1, boost }, real).pos, C)
    }
    expect(out(false)).toBeGreaterThan(ARENA.coronaR + 5) // never falls back in under thrust
    expect(out(false)).toBeLessThan(ARENA.coronaR + 15) // but only just climbs
    expect(out(true)).toBeGreaterThan(ARENA.coronaR + 25)
  })
  it('is solid: falling into it, you stop at its surface', () => {
    const f = fly(newFlight({ x: C.x, y: C.y, z: C.z - 150 }, 0, 40), 8, {}, real)
    expect(dist(f.pos, C)).toBeGreaterThanOrEqual(ARENA.starR * 1.05 - 0.01)
    expect(f.speed).toBeLessThan(15) // its speed into the star is gone, not banked
  })
})

describe('the edge of the arena', () => {
  for (const yaw of [0, 90, 180, 270])
    for (const pitch of [-30, 0, 30])
      it(`boosting out at yaw ${yaw}, pitch ${pitch} never leaves the scene`, () => {
        const { fwd, up } = basisOf(yaw, pitch, 0)
        let f: Flight = { ...newFlight(C, yaw, 60), fwd, up }
        f = fly(f, 25, { thrust: 1, boost: true }, space, (g) => {
          expect(g.pos.x).toBeGreaterThan(0)
          expect(g.pos.z).toBeGreaterThan(0)
          expect(g.pos.x).toBeLessThan(ARENA.sceneMax)
          expect(g.pos.z).toBeLessThan(ARENA.sceneMax)
          expect(g.pos.y).toBeLessThan(ARENA.ceilY + 3.01)
          expect(dist(g.pos, C)).toBeLessThanOrEqual(ARENA.radius + 6 + 0.01)
        })
      })
  it('warns past radius − 15', () => {
    expect(boundary({ x: C.x + ARENA.radius - 10, y: C.y, z: C.z }).warn).toBe(true)
    expect(boundary({ x: C.x + ARENA.radius - 30, y: C.y, z: C.z }).warn).toBe(false)
  })
  it('a fighter coasting out is pushed back inside', () => {
    const f = fly(newFlight({ x: C.x + ARENA.radius - 20, y: C.y, z: C.z }, 90, 30), 8)
    expect(dist(f.pos, C)).toBeLessThan(ARENA.radius)
    expect(f.vel.x).toBeLessThan(0)
  })
  it('a fighter diving at the hangar is kept above its roof', () => {
    const { fwd, up } = basisOf(180, -60, 0)
    const f = fly({ ...newFlight({ x: C.x, y: 40, z: 120 }, 180, 40), fwd, up }, 6, { thrust: 1 })
    expect(f.pos.y).toBeGreaterThan(14)
  })
  it('the whole carrier is solid: diving at its flank far from the hangar, you never end up inside the hull', () => {
    const { fwd, up } = basisOf(180, -30, 0)
    fly({ ...newFlight({ x: C.x + 90, y: 60, z: 110 }, 180, 60), fwd, up }, 8, { thrust: 1, boost: true }, space, (f) =>
      expect(insideHull(f.pos)).toBe(false)
    )
  })
  it('once the carrier has jumped away, its space is empty', () => {
    const { fwd, up } = basisOf(180, -30, 0)
    const gone: FlightEnv = { ...space, carrierGone: true }
    let inside = false
    fly({ ...newFlight({ x: C.x + 90, y: 60, z: 110 }, 180, 60), fwd, up }, 8, { thrust: 1 }, gone, (f) => (inside ||= insideHull(f.pos)))
    expect(inside).toBe(true)
  })
})

describe('the star', () => {
  it('a fighter flown straight into it touches it (and is destroyed: run.ts "star")', () => {
    let touched = false
    fly(newFlight({ x: C.x, y: C.y, z: C.z - 200 }, 0, 60), 10, { thrust: 1 }, space, (f) => (touched ||= touchesStar(f.pos)))
    expect(touched).toBe(true)
  })
  it('skimming the corona is not touching it', () => {
    expect(touchesStar({ x: C.x, y: C.y, z: C.z - ARENA.coronaR })).toBe(false)
  })
})

describe('the garden world', () => {
  it('is out of reach: flying straight at it, you stop at the arena edge, well short of it', () => {
    const toward = norm(sub(PLANET.c, C))
    const yaw = (Math.atan2(toward.x, toward.z) * 180) / Math.PI
    let f = newFlight(add(C, scale(toward, ARENA.radius - 40)), yaw, 50)
    f = fly(f, 10, { thrust: 1, boost: true }, space, (g) => {
      expect(dist(g.pos, PLANET.c)).toBeGreaterThan(PLANET.r + 10)
      expect(dist(g.pos, C)).toBeLessThanOrEqual(ARENA.radius + 6 + 0.01)
    })
  })
})

describe('held by a tendril', () => {
  it('slows to a crawl: the tendril holds it almost still', () => {
    const f = fly(start(30), 2, { thrust: 1, boost: true }, { ...space, speedCap: 6 })
    expect(f.speed).toBeLessThanOrEqual(6.01)
  })
})

describe('extra bodies (practice: "a regular sun and planet they can fly around with the gravity")', () => {
  const planet = { c: { x: C.x + 200, y: C.y, z: C.z }, r: 22, gm: 60000 }
  it('a body pulls you toward it, as well as the star', () => {
    const f0 = newFlight({ x: planet.c.x, y: planet.c.y, z: planet.c.z - 60 }, 90, 0)
    const f = fly(f0, 1, {}, { ...space, bodies: [planet] })
    expect(f.pos.z).toBeGreaterThan(f0.pos.z + 1)
  })
  it('a body is solid: flown straight at it, you never get inside', () => {
    let deepest = Infinity
    fly(newFlight({ x: planet.c.x, y: planet.c.y, z: planet.c.z - 120 }, 0, 60), 6, { thrust: 1 }, { ...space, bodies: [planet] }, (f) => {
      deepest = Math.min(deepest, dist(f.pos, planet.c))
    })
    expect(deepest).toBeGreaterThanOrEqual(planet.r)
  })
})

describe('dragScale (practice holds its orbit until you take the controls)', () => {
  it('without drag a coasting ship keeps its speed; with it, it slows', () => {
    const f0 = newFlight({ x: C.x - 150, y: C.y, z: C.z - 250 }, 0, 30)
    expect(fly(f0, 5, {}, { ...space, dragScale: 0 }).speed).toBeCloseTo(30, 1)
    expect(fly(f0, 5, {}, space).speed).toBeLessThan(20)
  })
})
