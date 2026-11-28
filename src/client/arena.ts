// The space around the fight: nothing at all (an unlit black dome over the explorer's sky, unlit black over its
// ground), the garden world the star lights, dim until the star is saved, and a few drifting rocks for speed.
import { engine, Entity, GltfContainer, LightSource, Material, MeshRenderer, Transform, Tween, EasingFunction } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { ARENA, PLANET } from '../shared/arena'
import { HANGAR } from '../shared/formation'
import { hudState } from './hudState'

export const world = { planet: 0 as Entity, planetDim: 0 as Entity, sun: 0 as Entity, air: 0 as Entity }
/** The garden world (shared PLANET): the model's radius is 90, so it's scaled to PLANET.r. */
export const PLANET_S = PLANET.r / 90
export const PLANET_AT = PLANET.c

export function buildArena() {
  const m = ARENA.sceneMax
  // the dark: a black dome over the whole arena hides the sky (flattened to stay under the scene's height limit)
  const dome = engine.addEntity()
  const top = ARENA.ceilY + 8
  // centred on the ground, so it meets the ground all the way round (its lower half is underground)
  Transform.create(dome, { position: Vector3.create(m / 2, 0, m / 2), scale: Vector3.create(m / 2 - 1, top, m / 2 - 1) })
  GltfContainer.create(dome, { src: 'assets/models/dome.glb' })

  // the explorer's ground, covered in unlit black everywhere but under the carrier's deck (which covers it already)
  // unlit black from a glTF (KHR_materials_unlit): the SDK's own unlit material takes the explorer's fog, navy far off
  const black = (e: Entity) => GltfContainer.create(e, { src: 'assets/models/void_box.glb' })
  const ground = (x0: number, x1: number, z0: number, z1: number) => {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create((x0 + x1) / 2, 0.02, (z0 + z1) / 2), scale: Vector3.create(x1 - x0, 0.04, z1 - z0) })
    black(e)
  }
  const hx0 = HANGAR.x0 - 6, hx1 = HANGAR.x1 + 6, hz1 = HANGAR.z1 + 4
  ground(0, m, hz1, m)
  ground(0, hx0, 0, hz1)
  ground(hx1, m, 0, hz1)

  // From the deck the player's own camera draws only ~800 m, and the dome's far wall is ~1 km off: the explorer's sky
  // would show through the bay. While you're on the deck, a black curtain stands behind the star to close the view.
  const curtain = engine.addEntity()
  const cz = ARENA.center.z + ARENA.starR + 50
  const half = Math.min(m / 2 - 2, (cz - HANGAR.z0) * 0.8)
  Transform.create(curtain, { position: Vector3.create(m / 2, 110, cz), scale: Vector3.Zero() })
  black(curtain)
  engine.addSystem(() => {
    const deck = hudState.mode === 'hangar' || hudState.mode === 'none'
    const t = Transform.getMutable(curtain)
    const want = deck ? half * 2 : 0
    if (t.scale.x !== want) t.scale = deck ? Vector3.create(half * 2, 220, 1) : Vector3.Zero()
  })
  // the garden world, in the north-east corner beyond the arena's reach
  const at = Vector3.create(PLANET_AT.x, PLANET_AT.y, PLANET_AT.z)
  world.planet = engine.addEntity()
  Transform.create(world.planet, { position: at, scale: Vector3.Zero() })
  GltfContainer.create(world.planet, { src: 'assets/models/planet_terrestrial.glb' })
  Tween.setRotateContinuous(world.planet, Quaternion.fromEulerDegrees(0, 1, 0), 2)
  // until its star is saved it's a dead, dark ball in the dark (lit, its grey crust read as the explorer's moon):
  // unlit, nearly black, findable only by the faint haze around it
  world.planetDim = engine.addEntity()
  const D = 90 * PLANET_S
  Transform.create(world.planetDim, { position: at, scale: Vector3.create(D, D, D) })
  GltfContainer.create(world.planetDim, { src: 'assets/models/dome.glb' }) // the dome's black ball: unlit, fogless
  // nothing in the dark lights it, so it carries its own: a faint haze now, its star's warm light once it's saved
  const R = 90 * PLANET_S
  world.air = engine.addEntity()
  Transform.create(world.air, { position: at, scale: Vector3.create(R * 2.25, R * 2.25, R * 2.25) })
  MeshRenderer.setSphere(world.air)
  airColour(false)
  world.sun = engine.addEntity()
  const toStar = Vector3.normalize(Vector3.subtract(Vector3.create(ARENA.center.x, ARENA.center.y, ARENA.center.z), at))
  Transform.create(world.sun, { position: Vector3.add(at, Vector3.scale(toStar, R * 2.2)) })
  LightSource.create(world.sun, { type: LightSource.Type.Point({}), color: Color3.create(1, 0.85, 0.6), intensity: 250000, range: R * 4, active: false })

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

function airColour(saved: boolean) {
  Material.setPbrMaterial(world.air, saved
    ? { albedoColor: Color4.create(0.4, 1, 0.6, 0.22), emissiveColor: Color3.create(0.35, 1, 0.55), emissiveIntensity: 2, transparencyMode: 2, castShadows: false }
    : { albedoColor: Color4.create(0.5, 0.45, 0.6, 0.12), emissiveColor: Color3.create(0.35, 0.3, 0.45), emissiveIntensity: 0.6, transparencyMode: 2, castShadows: false })
}

/** The star is saved: the garden world turns green. */
export function bloom() {
  LightSource.getMutable(world.sun).active = true
  airColour(true)
  Transform.getMutable(world.planetDim).scale = Vector3.Zero()
  Tween.createOrReplace(world.planet, {
    mode: Tween.Mode.Scale({ start: Vector3.create(PLANET_S, PLANET_S, PLANET_S), end: Vector3.create(PLANET_S * 1.12, PLANET_S * 1.12, PLANET_S * 1.12) }),
    duration: 3000,
    easingFunction: EasingFunction.EF_EASEOUTQUAD
  })
}
export function wilt() {
  LightSource.getMutable(world.sun).active = false
  airColour(false)
  Tween.deleteFrom(world.planet)
  Tween.setRotateContinuous(world.planet, Quaternion.fromEulerDegrees(0, 1, 0), 2)
  Transform.getMutable(world.planet).scale = Vector3.Zero()
  const D = 90 * PLANET_S
  Transform.getMutable(world.planetDim).scale = Vector3.create(D, D, D)
}
