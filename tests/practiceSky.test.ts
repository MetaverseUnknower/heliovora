import { describe, expect, it } from 'vitest'
import { ARENA } from '../src/shared/arena'
import { practicePlanet, PRACTICE_ORBIT_S } from '../src/shared/practiceSky'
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
