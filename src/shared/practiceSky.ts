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
export const PLANET_R = 24

/** The planet at time t (seconds): its centre, radius and pull. */
export function practicePlanet(t: number): Body {
  const a = (2 * Math.PI * t) / PRACTICE_ORBIT_S
  const C = ARENA.center
  return { c: { x: C.x + ORBIT_R * Math.cos(a), y: C.y + 25 * Math.sin(a * 2), z: C.z + ORBIT_R * Math.sin(a) }, r: PLANET_R, gm: 70000 }
}

/** It starts to grow when you come this close to its centre (m). */
export const GROW_FROM = 200
const ONSET = 40 // over the first 40 m it eases into growing (no sudden lurch)
/** The planet's radius as seen (and felt) from `d` metres from its centre (LIV-243: "as you approach the garden planet
 *  ... the planet grows bigger as you descend"): its own 24 m from afar; inside GROW_FROM it grows a metre for every
 *  metre you close, so the world swells to fill the view and rushes up to meet you. Your altitude (d - radius) only ever
 *  falls as you approach, and you touch down at touchdownDistance(), the planet several times its size. */
export function grownRadius(d: number): number {
  const x = Math.max(0, GROW_FROM - d)
  return PLANET_R + (x < ONSET ? (x * x) / (2 * ONSET) : x - ONSET / 2)
}
/** How far from its centre you meet its grown surface. */
export function touchdownDistance(): number {
  let lo = PLANET_R, hi = GROW_FROM
  for (let k = 0; k < 60; k++) {
    const m = (lo + hi) / 2
    if (m - grownRadius(m) > 0) hi = m
    else lo = m
  }
  return hi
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

/** Where a sphere of radius r, seen from d away, outlines on the plane through its centre facing you: the tangent
 *  cone's radius there, r·d/√(d²−r²) (its radius from afar, wider up close). The atmosphere halo is sized to it. */
export function silhouetteRadius(r: number, d: number): number {
  return (r * d) / Math.sqrt(Math.max(1e-6, d * d - r * r))
}

/** The halo's strength by altitude (m): full from 40 m up, gone at the surface, where the air is around you. */
export function haloFade(alt: number): number {
  const k = Math.max(0, Math.min(1, alt / 40))
  return k * k * (3 - 2 * k)
}
