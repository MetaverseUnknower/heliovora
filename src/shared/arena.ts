// The arena: a big sphere around the star, centred in the scene, flattened by the scene's height limit. Everything
// outside the scene's parcels, below the ground or above that limit is hidden (unity-explorer ConfigureSceneMaterial's
// vertical clipping, -0.01 .. height). In Genesis City the height is log2(parcels + 1) × 20 m (263 m here); everywhere
// else, a World and the local preview included, it's a fixed 330 m (ParcelMathHelper.FIXED_SCENE_HEIGHT;
// LoadScenePointerSystemBase limits by parcels only when realmData.IsGenesis()). Heliovora is a World (playtest: "seems
// to be a vertical limitation on flight that does not match the horizontal area": it was capped at the Genesis height).
export const WORLD_HEIGHT = 330
import { PARCELS_SIDE } from '../config'
import { Vec3 } from './vec'

export type Arena = { center: Vec3; radius: number; floorY: number; ceilY: number; starR: number; coronaR: number; sceneMax: number }

export function arenaFor(side: number): Arena {
  const sceneMax = side * 16
  const ceilY = WORLD_HEIGHT - 10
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

/** The garden world the star lights: out in the scene's north-east corner, beyond the arena's edge where no one can
 *  fly, a landmark to steer by (and, saved, what you were fighting for). */
const PLANET_R = Math.min(60, Math.round(ARENA.radius * 0.155))
const PLANET_K = ARENA.sceneMax / 2 - PLANET_R - 22
export const PLANET = {
  c: { x: ARENA.center.x + PLANET_K, y: ARENA.center.y + 20, z: ARENA.center.z + PLANET_K },
  r: PLANET_R
}
