import { describe, expect, it } from 'vitest'
import { ARENA } from '../src/shared/arena'
import { practicePlanet, practiceStart, PRACTICE_ORBIT_S, PRACTICE_SKY_T0 } from '../src/shared/practiceSky'
import { newFlight, stepFlight } from '../src/shared/flight'
import { dist } from '../src/shared/vec'

describe('the practice sky (playtest: "a regular sun and planet they can fly around with the gravity to practice")', () => {
  it('the planet circles the sun, clear of its corona, inside the arena', () => {
    for (let t = 0; t < PRACTICE_ORBIT_S; t += 10) {
      const p = practicePlanet(t)
      const d = dist(p.c, ARENA.center)
      expect(d - p.r).toBeGreaterThan(ARENA.coronaR + 40)
      expect(d + p.r).toBeLessThan(ARENA.radius - 40)
    }
  })
  it('it moves, slowly enough to chase', () => {
    const a = practicePlanet(0).c, b = practicePlanet(10).c
    expect(dist(a, b)).toBeGreaterThan(1)
    expect(dist(a, b) / 10).toBeLessThan(15) // metres a second: well under cruise (35)
  })
})

describe('the practice start (playtest: "on a path to orbit around the sun, not crash into it")', () => {
  it('left alone, the ship circles the sun for minutes, clear of its corona and the arena edge, planet and all', () => {
    const s = practiceStart()
    let f = newFlight(s.pos, s.yaw, 0)
    f = { ...f, vel: s.vel }
    let near = Infinity, far = 0
    const none = { yaw: 0, pitch: 0, roll: 0, thrust: 0, lift: 0, strafe: 0, boost: false, dodge: null, uTurn: false }
    for (let t = 0; t < 120; t += 1 / 30) {
      f = stepFlight(f, none, { gravity: 1, steer: 1, drag: { x: 0, y: 0, z: 0 }, bodies: [practicePlanet(t + PRACTICE_SKY_T0)], dragScale: 0 }, 1 / 30)
      const d = dist(f.pos, ARENA.center)
      near = Math.min(near, d)
      far = Math.max(far, d)
    }
    expect(near).toBeGreaterThan(ARENA.coronaR + 30)
    expect(far).toBeLessThan(ARENA.radius - 40)
  })
  it('it faces along its orbit, with the sun off to one side', () => {
    const s = practiceStart()
    const fwd = { x: Math.sin((s.yaw * Math.PI) / 180), y: 0, z: Math.cos((s.yaw * Math.PI) / 180) }
    const toSun = { x: ARENA.center.x - s.pos.x, y: 0, z: ARENA.center.z - s.pos.z }
    expect(Math.abs(fwd.x * toSun.x + fwd.z * toSun.z) / Math.hypot(toSun.x, toSun.z)).toBeLessThan(0.05)
  })
})
