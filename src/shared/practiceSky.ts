// The practice sky (pure; playtest: "in practice mode, let's make the black sun a regular sun and planet they can fly
// around with the gravity to practice"). The star burns as a plain sun, and a planet circles it slowly; both pull, so a
// new pilot can try slingshots before the real fight. The planet is solid (flight.ts Body).
import { ARENA } from './arena'
import { Body } from './flight'
import { GRAV_CAP, GRAV_GM } from './tuning'
import { Vec3 } from './vec'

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

/** The sky's clock starts this far in, so the planet begins ahead and to the right, in view. */
export const PRACTICE_SKY_T0 = PRACTICE_ORBIT_S / 12
const START_R = 300

/** Where practice starts (playtest: "on a path to orbit around the sun, not crash into it"): south of the sun, already
 *  moving at circular-orbit speed along the orbit (west), facing that way with the sun off to the right. West, at 300 m:
 *  the planet's pull bends the orbit (155-392 m from the sun over two minutes) but never throws it out or in; heading
 *  east, or from 260 m, it slingshot the ship to the arena's edge (practiceSky.test.ts). The client
 *  holds drag off until you touch thrust, strafe, climb or boost (flight.ts dragScale), so left alone it keeps orbiting. */
export function practiceStart(): { pos: Vec3; vel: Vec3; yaw: number } {
  const C = ARENA.center
  const g = Math.min(GRAV_CAP, GRAV_GM / (START_R * START_R))
  const v = Math.sqrt(g * START_R)
  return { pos: { x: C.x, y: C.y, z: C.z - START_R }, vel: { x: -v, y: 0, z: 0 }, yaw: 270 }
}
