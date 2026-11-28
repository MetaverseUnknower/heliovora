import { describe, expect, it } from 'vitest'
import { ARENA, PLANET } from '../src/shared/arena'
import { boundary, Flight, FlightEnv, FlightInput, forward, newFlight, pullAt, rolling, stepFlight } from '../src/shared/flight'
import { BOOST, CRUISE, DASH_SPEED, ROLL_TIME, TURN_RATE, UTURN_TIME } from '../src/shared/tuning'
import { dist, len, sub } from '../src/shared/vec'

const DT = 1 / 60
const none: FlightInput = { turnX: 0, turnY: 0, boost: false, brake: false, roll: null, uTurn: false }
const calm: FlightEnv = { pull: { x: 0, y: 0, z: 0 }, steer: 1, drag: { x: 0, y: 0, z: 0 } }
const C = ARENA.center
// a spot well inside the arena, clear of the star, heading north (+z)
const start = () => newFlight({ x: C.x - 60, y: C.y, z: C.z - 40 }, 0)

function fly(f: Flight, s: number, i: Partial<FlightInput> = {}, env: FlightEnv = calm, each?: (f: Flight) => void) {
  for (let t = 0; t < s - 1e-9; t += DT) {
    f = stepFlight(f, { ...none, ...i }, env, DT)
    each?.(f)
  }
  return f
}

describe('free flight', () => {
  it('cruises straight along its heading', () => {
    const f0 = start()
    const f = stepFlight(f0, none, calm, DT)
    const d = sub(f.pos, f0.pos)
    const fw = forward(0, 0)
    expect(d.x).toBeCloseTo(fw.x * CRUISE * DT, 4)
    expect(d.z).toBeCloseTo(fw.z * CRUISE * DT, 4)
  })
  it('turns at TURN_RATE, and a fifth of that while held', () => {
    expect(fly(start(), 1, { turnX: 1 }).yaw).toBeCloseTo(TURN_RATE, 0)
    expect(Math.abs(fly(start(), 1, { turnX: 1 }).yaw - TURN_RATE)).toBeLessThan(1)
    const held = fly(start(), 1, { turnX: 1 }, { ...calm, steer: 0.2 })
    expect(Math.abs(held.yaw - TURN_RATE / 5)).toBeLessThan(1)
  })
  it('clamps pitch at ±70', () => {
    expect(fly(start(), 1.2, { turnY: 1 }).pitch).toBeCloseTo(70)
    expect(fly(start(), 1.2, { turnY: -1 }).pitch).toBeCloseTo(-70)
  })
  it('banks into a turn and levels out after', () => {
    const f = fly(start(), 1, { turnX: 1 })
    expect(f.bank).toBeGreaterThan(20)
    expect(Math.abs(fly(f, 2).bank)).toBeLessThan(1)
  })
  it('boosts while the tank lasts, then falls back to cruise', () => {
    expect(fly(start(), 2, { boost: true }).speed).toBeGreaterThan(BOOST - 3)
    expect(fly(start(), 7, { boost: true }).speed).toBeLessThan(CRUISE + 1)
  })
  it('rolls sideways for ROLL_TIME, then waits out the cooldown', () => {
    const f0 = start()
    const r = stepFlight(f0, { ...none, roll: 'right' }, calm, DT)
    expect(rolling(r)).toBe(true)
    const after = fly(r, ROLL_TIME - DT)
    expect(rolling(after)).toBe(false)
    // heading north, right is +x: the dash moved it about DASH_SPEED × ROLL_TIME east
    expect(after.pos.x - f0.pos.x).toBeGreaterThan(DASH_SPEED * ROLL_TIME * 0.9)
    const again = stepFlight(after, { ...none, roll: 'left' }, calm, DT)
    expect(rolling(again)).toBe(false)
  })
  it('U-turns: 180° in UTURN_TIME, pitch back near where it started', () => {
    const f0 = start()
    const f = fly(stepFlight(f0, { ...none, uTurn: true }, calm, DT), UTURN_TIME)
    const turned = (((f.yaw - f0.yaw) % 360) + 360) % 360
    expect(Math.abs(turned - 180)).toBeLessThan(2)
    expect(Math.abs(f.pitch - f0.pitch)).toBeLessThan(3)
  })
})

describe('the pull', () => {
  it('is zero outside the arena and points at the star inside', () => {
    expect(len(pullAt({ x: C.x + ARENA.radius + 5, y: C.y, z: C.z }, false))).toBe(0)
    const p = pullAt({ x: C.x + 50, y: C.y, z: C.z }, false)
    expect(p.x).toBeLessThan(0)
    expect(Math.abs(p.y) + Math.abs(p.z)).toBeLessThan(1e-9)
  })
  it('grows nearer the star, ×4 while it inhales', () => {
    const far = len(pullAt({ x: C.x + 90, y: C.y, z: C.z }, false))
    const near = len(pullAt({ x: C.x + 40, y: C.y, z: C.z }, false))
    expect(near).toBeGreaterThan(far)
    expect(len(pullAt({ x: C.x + 40, y: C.y, z: C.z }, true))).toBeCloseTo(near * 4)
  })
  it('is beaten by boosting, even while it inhales', () => {
    const at = { x: C.x + ARENA.coronaR + 2, y: C.y, z: C.z }
    expect(len(pullAt(at, true))).toBeLessThan(BOOST)
  })
})

describe('the arena edge (Review Focus 5)', () => {
  const headings: [number, number][] = [
    [0, 0],
    [90, 0],
    [200, 0],
    [0, 60],
    [0, -60],
    [45, 70]
  ]
  for (const [yaw, pitch] of headings)
    it(`boosting out at yaw ${yaw}, pitch ${pitch} never leaves the scene`, () => {
      let f = newFlight({ x: C.x + 70, y: C.y, z: C.z }, yaw)
      f = { ...f, pitch }
      let worst = 0
      let n = 0
      fly(f, 60, { boost: true, turnY: pitch > 0 ? 1 : pitch < 0 ? -1 : 0, roll: null }, calm, (g) => {
        n++
        worst = Math.max(worst, dist(g.pos, C))
        expect(g.pos.y).toBeLessThanOrEqual(ARENA.ceilY + 4)
        expect(g.pos.y).toBeGreaterThanOrEqual(ARENA.floorY - 4)
        expect(g.pos.x).toBeGreaterThan(0)
        expect(g.pos.x).toBeLessThan(ARENA.sceneMax)
        expect(g.pos.z).toBeGreaterThan(0)
        expect(g.pos.z).toBeLessThan(ARENA.sceneMax)
      })
      expect(n).toBeGreaterThan(0)
      expect(worst).toBeLessThanOrEqual(ARENA.radius + 8)
    })
  it('rolling outward over and over stays inside too', () => {
    let f = newFlight({ x: C.x + 90, y: C.y, z: C.z }, 90)
    for (let t = 0; t < 30; t += DT) {
      f = stepFlight(f, { ...none, boost: true, turnX: -1, roll: 'left' }, calm, DT)
      expect(dist(f.pos, C)).toBeLessThanOrEqual(ARENA.radius + 8)
    }
  })
  it('warns past radius − 15', () => {
    expect(boundary({ x: C.x + ARENA.radius - 20, y: C.y, z: C.z }).warn).toBe(false)
    expect(boundary({ x: C.x + ARENA.radius - 10, y: C.y, z: C.z }).warn).toBe(true)
    expect(boundary({ x: C.x, y: ARENA.ceilY - 5, z: C.z }).warn).toBe(true)
  })
})

describe('turning home at the edge', () => {
  it('a fighter flying straight out comes back inside within 6 s', () => {
    let f = newFlight({ x: C.x, y: C.y, z: C.z + ARENA.radius - 20 }, 0)
    f = fly(f, 6)
    expect(dist(f.pos, C)).toBeLessThan(ARENA.radius - 15)
  })
})

describe('the carrier', () => {
  it('a fighter diving at the hangar is kept above its roof', () => {
    // over the hangar (formation.ts: x 222..290, z 4..48, roof at 14 + hull 4), nose down
    let f = { ...newFlight({ x: 256, y: 40, z: 30 }, 0), pitch: -60 }
    for (let t = 0; t < 4; t += DT) {
      f = stepFlight(f, { ...none, turnY: -1 }, calm, DT)
      if (f.pos.z < 52) expect(f.pos.y).toBeGreaterThanOrEqual(21.9)
    }
  })
})

describe('the star itself', () => {
  it('is solid: flying straight at it stops at its surface', () => {
    let f = newFlight({ x: C.x, y: C.y, z: C.z - ARENA.starR - 20 }, 0)
    for (let t = 0; t < 4; t += DT) {
      f = stepFlight(f, none, calm, DT)
      expect(dist(f.pos, C)).toBeGreaterThanOrEqual(ARENA.starR * 1.05 - 0.01)
    }
  })
  it('lets cruising beat the steady pull, but only boosting beats the inhale', () => {
    const at = { x: C.x + ARENA.coronaR + 2, y: C.y, z: C.z }
    expect(len(pullAt(at, false))).toBeLessThan(CRUISE)
    expect(len(pullAt(at, true))).toBeGreaterThan(CRUISE)
    expect(len(pullAt(at, true))).toBeLessThan(BOOST)
  })
})

describe('held by a tendril', () => {
  it('slows to a crawl: the tendril holds it almost still', () => {
    const f = fly(start(), 3, {}, { ...calm, steer: 0.2, speedCap: 6 })
    expect(f.speed).toBeLessThanOrEqual(6.5)
  })
})

describe('the garden world', () => {
  it('is inside the dome and the arena, clear of the star, and solid', () => {
    const dome = (p: { x: number; y: number; z: number }) =>
      ((p.x - ARENA.sceneMax / 2) / (ARENA.sceneMax / 2 - 1)) ** 2 + (p.y / (ARENA.ceilY + 8)) ** 2 + ((p.z - ARENA.sceneMax / 2) / (ARENA.sceneMax / 2 - 1)) ** 2
    // its farthest point from the scene's middle is still inside the dome
    const far = { x: PLANET.c.x + PLANET.r * 0.71, y: PLANET.c.y + PLANET.r * 0.5, z: PLANET.c.z + PLANET.r * 0.71 }
    expect(dome(far)).toBeLessThan(1)
    expect(dist(PLANET.c, C) - PLANET.r).toBeGreaterThan(ARENA.coronaR + 30)
    let f = newFlight({ x: PLANET.c.x - PLANET.r - 15, y: PLANET.c.y, z: PLANET.c.z }, 90)
    for (let t = 0; t < 3; t += DT) {
      f = stepFlight(f, none, calm, DT)
      expect(dist(f.pos, PLANET.c)).toBeGreaterThanOrEqual(PLANET.r * 1.05 - 0.01)
    }
  })
})
