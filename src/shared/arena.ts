// The arena: a big sphere around the star, centred in the scene, flattened by the scene's height limit
// (log2(parcels + 1) × 20 m). Everything outside the scene's parcels or above that limit is hidden.
import { PARCELS_SIDE } from '../config'
import { Vec3 } from './vec'

export type Arena = { center: Vec3; radius: number; floorY: number; ceilY: number; starR: number; coronaR: number; sceneMax: number }

export function arenaFor(side: number): Arena {
  const sceneMax = side * 16
  const ceilY = Math.log2(side * side + 1) * 20 - 10
  const floorY = 10
  const radius = sceneMax / 2 - 12
  // the star keeps its size in a bigger arena (more room to fly, not a bigger target); small test worlds shrink it
  const starR = Math.min(41, Math.round(radius / 6))
  return {
    center: { x: sceneMax / 2, y: (floorY + ceilY) / 2, z: sceneMax / 2 },
    radius,
    floorY,
    ceilY,
    starR,
    coronaR: starR * 1.35,
    sceneMax
  }
}

export const ARENA = arenaFor(PARCELS_SIDE)

/** The garden world the star lights: inside the black dome (whose round edge doesn't reach the scene's corners),
 *  north-east of the star, and solid. */
export const PLANET = {
  c: { x: ARENA.center.x + Math.min(ARENA.radius * 0.42, 102), y: ARENA.center.y - 10, z: ARENA.center.z + Math.min(ARENA.radius * 0.42, 102) },
  r: Math.min(38, Math.round(ARENA.radius * 0.155))
}
