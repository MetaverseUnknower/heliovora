// The space around the fight: nothing at all (an unlit black dome over the explorer's sky, unlit black over its
// ground), the garden world the star lights, dim until the star is saved, and a few drifting rocks for speed.
import { EnvironmentFog, InputAction, Skybox, Sun, TouchScreenControls, engine, Entity, GltfContainer, LightSource, Material, MeshRenderer, Transform, Tween, EasingFunction } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { ARENA, PLANET } from '../shared/arena'
import { hudState } from './hudState'
import { haloLook, makeHalo, placeHalo } from './atmosphere'

export const world = { planet: 0 as Entity, planetDim: 0 as Entity, sun: 0 as Entity, air: 0 as Entity }
/** The garden world (shared PLANET): the model's radius is 90, so it's scaled to PLANET.r. */
export const PLANET_S = PLANET.r / 90
export const PLANET_AT = PLANET.c

/** The starfield (tools/make-sky.py): 8192 px on desktop; on phones the 4096 px copy, a quarter of the video memory
 *  (the explorer loads it uncompressed: ~100 MB at 8192). */
export function setSky(phone: boolean) {
  const s = Skybox.getMutableOrNull(engine.RootEntity)
  if (s) s.skyboxTexture = phone ? 'assets/images/space-sky-4k.jpg' : 'assets/images/space-sky.jpg'
}

export function buildArena() {
  const m = ARENA.sceneMax
  // the sky itself: black, full of stars to steer by (a galaxy band, a nebula, a few bright ones: tools/make-sky.py),
  // with no fog and the sun's disc hidden. The sky's colours set the ambient light: nearly none, so the dark is dark
  // and you see by the ship's lights and the star's.
  const dim = (r: number, g: number, b: number) => ({ keys: [{ time: 0, color: Color4.create(r, g, b, 1) }] })
  // (the sky's picture itself is set once the platform is known: setSky)
  Skybox.createOrReplace(engine.RootEntity, {
    skyColors: { zenith: dim(0.03, 0.03, 0.045), horizon: dim(0.03, 0.03, 0.045), nadir: dim(0.02, 0.02, 0.03) }
  })
  // ...and if the explorer never says what it runs on, the desktop one after 3 s
  let skyWait = 0
  engine.addSystem(function skyFallback(dt) {
    skyWait += dt
    const sky = Skybox.getOrNull(engine.RootEntity)
    if (sky?.skyboxTexture) engine.removeSystem(skyFallback)
    else if (skyWait > 3) setSky(false)
  })
  EnvironmentFog.createOrReplace(engine.RootEntity, { density: 0, color: dim(0, 0, 0) })
  Sun.createOrReplace(engine.RootEntity, { visible: false, intensity: 0.15 })
  // phones: while flying, the on-screen buttons are the fighter's: the big button fires (F), plus boost (E), dodge
  // (jump) and flip (2); the rest are hidden, and so is the explorer's reticle (ours is in the HUD). On the deck the
  // normal buttons come back. Desktop ignores this component.
  let flightPad: boolean | null = null
  engine.addSystem(() => {
    const flying = hudState.mode === 'pilot' || hudState.mode === 'copilot'
    if (flying === flightPad) return
    flightPad = flying
    TouchScreenControls.createOrReplace(engine.RootEntity, flying
      ? {
          mainAction: InputAction.IA_SECONDARY,
          touchInputs: [InputAction.IA_ACTION_3, InputAction.IA_ACTION_5, InputAction.IA_ACTION_6, InputAction.IA_POINTER].map((a) => ({ inputAction: a, hide: true })),
          hideJoystick: false,
          hideCrosshair: true
        }
      : { touchInputs: [], hideJoystick: false, hideCrosshair: false })
  })

  // no floor: space goes on below you too (playtest: "there still seems to be a ground"). scene.json sets
  // landscapeTerrain false so the explorer draws no terrain under the scene either.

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
  // its air (atmosphere.ts): a limb of haze round its outline (it was a milky see-through ball), placed each frame for
  // the camera; it grows with the planet as it blooms
  world.air = makeHalo(AIR_DEAD.color, AIR_DEAD.k)
  let airR = R
  engine.addSystem(() => {
    const k = hudState.worldSaved ? Transform.get(world.planet).scale.x / PLANET_S : 1
    airR = R * Math.max(1, k)
    placeHalo(world.air, PLANET_AT, airR)
  })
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

// the garden world's air: a faint grey-violet haze round a dead world; a bright green-blue limb once it blooms
const AIR_DEAD = { color: Color3.create(0.45, 0.4, 0.6), k: 0.5 }
const AIR_SAVED = { color: Color3.create(0.45, 1, 0.75), k: 1.6 }
function airColour(saved: boolean) {
  const a = saved ? AIR_SAVED : AIR_DEAD
  haloLook(world.air, a.color, a.k)
}

/** The star is saved: the garden world turns green. */
export function bloom() {
  hudState.worldSaved = true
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
  hudState.worldSaved = false
  LightSource.getMutable(world.sun).active = false
  airColour(false)
  Tween.deleteFrom(world.planet)
  Tween.setRotateContinuous(world.planet, Quaternion.fromEulerDegrees(0, 1, 0), 2)
  Transform.getMutable(world.planet).scale = Vector3.Zero()
  const D = 90 * PLANET_S
  Transform.getMutable(world.planetDim).scale = Vector3.create(D, D, D)
}
