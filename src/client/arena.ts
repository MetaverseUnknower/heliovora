// The space around the fight: the night sky (the skybox at midnight is full of stars), the garden world the star
// lights, dim until the star is saved, and a few drifting rocks for a sense of speed.
import { engine, Entity, GltfContainer, Material, MeshRenderer, Transform, Tween, EasingFunction } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { ARENA } from '../shared/arena'

export const world = { planet: 0 as Entity, planetDim: 0 as Entity }

export function buildArena() {
  const m = ARENA.sceneMax
  // the dark: a black dome over the whole arena hides the sky (flattened to stay under the scene's height limit)
  const dome = engine.addEntity()
  const top = ARENA.ceilY + 8
  // centred on the ground, so it meets the ground all the way round (its lower half is underground)
  Transform.create(dome, { position: Vector3.create(m / 2, 0, m / 2), scale: Vector3.create(m / 2 - 1, top, m / 2 - 1) })
  GltfContainer.create(dome, { src: 'assets/models/dome.glb' })
  // the garden world, in the north-east corner beyond the arena's reach
  const at = Vector3.create(m - 34, ARENA.ceilY - 40, m - 34)
  world.planet = engine.addEntity()
  Transform.create(world.planet, { position: at, scale: Vector3.create(0.2, 0.2, 0.2) })
  GltfContainer.create(world.planet, { src: 'assets/models/planet_barren.glb' })
  Tween.setRotateContinuous(world.planet, Quaternion.fromEulerDegrees(0, 1, 0), 2)

  // rocks drifting through the arena's outer ring
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + i * 0.37
    const r = ARENA.radius * (0.62 + 0.3 * ((i * 7) % 5) / 5)
    const y = ARENA.floorY + 15 + ((i * 37) % 90) * ((ARENA.ceilY - ARENA.floorY - 30) / 90)
    const e = engine.addEntity()
    const s = 1.5 + ((i * 13) % 7) * 0.6
    Transform.create(e, {
      position: Vector3.create(ARENA.center.x + Math.cos(a) * r, y, ARENA.center.z + Math.sin(a) * r),
      scale: Vector3.create(s, s * 0.7, s * 0.9),
      rotation: Quaternion.fromEulerDegrees(i * 31, i * 47, i * 13)
    })
    MeshRenderer.setSphere(e)
    Material.setPbrMaterial(e, { albedoColor: Color4.create(0.16, 0.13, 0.15, 1), roughness: 0.95 })
    Tween.setRotateContinuous(e, Quaternion.fromEulerDegrees(i % 2 ? 1 : -1, 1, 0), 8 + (i % 5) * 3)
  }
}

/** The star is saved: the garden world turns green. */
export function bloom() {
  GltfContainer.createOrReplace(world.planet, { src: 'assets/models/planet_terrestrial.glb' })
  Tween.createOrReplace(world.planet, {
    mode: Tween.Mode.Scale({ start: Vector3.create(0.2, 0.2, 0.2), end: Vector3.create(0.24, 0.24, 0.24) }),
    duration: 3000,
    easingFunction: EasingFunction.EF_EASEOUTQUAD
  })
}
export function wilt() {
  Tween.deleteFrom(world.planet)
  Transform.getMutable(world.planet).scale = Vector3.create(0.2, 0.2, 0.2)
  GltfContainer.createOrReplace(world.planet, { src: 'assets/models/planet_barren.glb' })
  Tween.setRotateContinuous(world.planet, Quaternion.fromEulerDegrees(0, 1, 0), 2)
}
