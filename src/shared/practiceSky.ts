// The practice sky (pure; playtest: "in practice mode, let's make the black sun a regular sun and planet they can fly
// around with the gravity to practice"). The star burns as a plain sun, and a planet circles it slowly; both pull, so a
// new pilot can try slingshots before the real fight. The planet is solid (flight.ts Body).
import { ARENA } from './arena'
import { Body } from './flight'

/** Seconds for one orbit. */
export const PRACTICE_ORBIT_S = 150
const ORBIT_R = 210
const PLANET_R = 24

/** The planet at time t (seconds): its centre, radius and pull. */
export function practicePlanet(t: number): Body {
  const a = (2 * Math.PI * t) / PRACTICE_ORBIT_S
  const C = ARENA.center
  return { c: { x: C.x + ORBIT_R * Math.cos(a), y: C.y + 25 * Math.sin(a * 2), z: C.z + ORBIT_R * Math.sin(a) }, r: PLANET_R, gm: 70000 }
}
