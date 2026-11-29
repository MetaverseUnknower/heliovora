// A fighter flying into the star goes up in a dramatic explosion (playtest: "can we add a dramatic explosion when a
// player hits the sun?"), seen by everyone, where the server last heard it was (run.ts: the down event's star and
// at). A white-hot flash, a fireball swelling and burning down through orange to red, a shockwave ring racing out,
// burning debris flung every way, a burst of light, the boom; the pilot who went in feels it shake.
import {
  engine, Entity, LightSource, Material, MaterialTransparencyMode, MeshRenderer, ParticleSystem,
  PBParticleSystem_BlendMode, PBParticleSystem_SimulationSpace, Transform
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { ARENA } from '../shared/arena'
import { RunEvent } from '../shared/run'
import { norm, sub, Vec3 } from '../shared/vec'
import { play } from './audio'
import { mySeat } from './me'
import { onEvent } from './net'
import { drawnAt } from './positions'
import { starFx } from './starView'

type Boom = { at: Vec3; t0: number; k: number; parts: Entity[]; flash: Entity; fire: Entity[]; ring: Entity; light: Entity; debris: Entity }
const booms: Boom[] = []
/** The last time your own fighter went into the star, and where: launch.ts holds the camera on it a moment. */
export const myBoom = { at: null as Vec3 | null, t0: 0 }
const LIFE_MS = 3200

function sphere(at: Vec3, col: Color3, emit: number, alpha: number): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: Vector3.create(at.x, at.y, at.z), scale: Vector3.Zero() })
  MeshRenderer.setSphere(e)
  Material.setPbrMaterial(e, {
    albedoColor: Color4.create(col.r, col.g, col.b, alpha), emissiveColor: col, emissiveIntensity: emit, castShadows: false,
    transparencyMode: alpha < 1 ? MaterialTransparencyMode.MTM_ALPHA_BLEND : MaterialTransparencyMode.MTM_OPAQUE
  })
  return e
}

/** `k`: its size (1: flown into the star; smaller: shot down, the fighter breaking apart, no shockwave). */
export function explode(at: Vec3, k = 1) {
  // the ring lies across the line from the star, so it reads as a blast off its surface
  const out = norm(sub(at, ARENA.center))
  const flash = sphere(at, Color3.create(1, 0.97, 0.85), 14, 1)
  const fire = [
    sphere(at, Color3.create(1, 0.75, 0.25), 6, 0.85),
    sphere(at, Color3.create(1, 0.45, 0.1), 4, 0.6),
    sphere(at, Color3.create(0.85, 0.2, 0.05), 2.5, 0.45)
  ]
  const ring = engine.addEntity()
  Transform.create(ring, {
    position: Vector3.create(at.x, at.y, at.z),
    rotation: Quaternion.fromToRotation(Vector3.Up(), Vector3.create(out.x, out.y, out.z)),
    scale: Vector3.Zero()
  })
  MeshRenderer.setCylinder(ring, 1, 1)
  Material.setPbrMaterial(ring, {
    albedoColor: Color4.create(1, 0.8, 0.5, 0.35), emissiveColor: Color3.create(1, 0.7, 0.35), emissiveIntensity: 3,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND, castShadows: false
  })
  const light = engine.addEntity()
  Transform.create(light, { position: Vector3.create(at.x, at.y, at.z) })
  LightSource.create(light, { type: LightSource.Type.Point({}), color: Color3.create(1, 0.6, 0.25), intensity: 0, range: 220 })
  // burning debris, flung every way at once
  const debris = engine.addEntity()
  Transform.create(debris, { position: Vector3.create(at.x, at.y, at.z) })
  ParticleSystem.create(debris, {
    active: true,
    rate: 0,
    maxParticles: 160,
    lifetime: 2.2,
    gravity: 0,
    initialSize: { start: 0.6 * Math.max(0.6, k), end: 1.6 * Math.max(0.6, k) },
    sizeOverTime: { start: 1, end: 0.2 },
    initialColor: { start: Color4.create(1, 0.9, 0.6, 1), end: Color4.create(1, 0.55, 0.2, 1) },
    colorOverTime: { start: Color4.create(1, 0.75, 0.3, 1), end: Color4.create(0.6, 0.1, 0.02, 0) },
    initialVelocitySpeed: { start: 25 * Math.max(0.5, k), end: 70 * Math.max(0.5, k) },
    blendMode: PBParticleSystem_BlendMode.PSB_ADD,
    billboard: true,
    shape: { $case: 'sphere', sphere: { radius: 1.5 } },
    loop: false,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    texture: { src: 'assets/images/fx/soft-dot.png' },
    bursts: { values: [{ time: 0, count: Math.round(140 * Math.max(0.4, k)) }] }
  })
  booms.push({ at, t0: Date.now(), parts: [flash, ...fire, ring, light, debris], flash, fire, ring, light, debris, k })
  play('boom', 'fx_explode', k >= 1 ? 1 : 0.6)
}

const ease = (u: number) => 1 - (1 - u) * (1 - u)

/** Your own fighter just touched the star: blow up now, without waiting for the server (playtest: "make the explosion
 *  more instant when you hit the surface"); its down event, when it comes, is then skipped (it's this one). */
export function crashHere(at: Vec3) {
  explode(at, 1)
  starFx.shake = 2.2
  myBoom.at = at
  myBoom.t0 = Date.now()
}

/** The camera watching your blast: drawing back from it, `since` seconds in (pilot.ts, then launch.ts once down). */
export function boomView(at: Vec3, since: number): { pos: Vec3; look: Vec3 } {
  const out = norm(sub(at, ARENA.center))
  const back = 45 + since * 18
  return { pos: { x: at.x + out.x * back, y: at.y + out.y * back + 12 + since * 4, z: at.z + out.z * back }, look: at }
}

export function setupExplosions() {
  onEvent((e: RunEvent) => {
    if (e.kind !== 'down') return
    const at = e.at ?? drawnAt(e.fighterId)
    if (!at) return
    // your own crash already went up the moment you touched the star (crashHere)
    if (e.star && mySeat()?.fighterId === e.fighterId && Date.now() - myBoom.t0 < 5000) return
    explode(at, e.star ? 1 : 0.4)
    // the pilot (and copilot) who went in feel it
    if (mySeat()?.fighterId === e.fighterId) {
      starFx.shake = e.star ? 2.2 : 1.2
      if (!e.star) return
      myBoom.at = at
      myBoom.t0 = Date.now()
    }
  })
  engine.addSystem(() => {
    const now = Date.now()
    for (let i = booms.length - 1; i >= 0; i--) {
      const b = booms[i]
      const s = (now - b.t0) / 1000
      const set = (e: Entity, v: number) => {
        const k = v * b.k
        Transform.getMutable(e).scale = Vector3.create(k, k, k)
      }
      // the flash: white-hot, gone in under half a second
      set(b.flash, s < 0.12 ? (s / 0.12) * 16 : Math.max(0, 16 * (1 - (s - 0.12) / 0.35)))
      // the fireball: three shells swelling at different rates, then burning down
      b.fire.forEach((f, k) => {
        const grow = 1.1 + k * 0.5
        const peak = 14 + k * 7
        set(f, s < grow ? ease(s / grow) * peak : Math.max(0, peak * (1 - (s - grow) / (2.2 - k * 0.3))))
      })
      // the shockwave: a thin ring racing out
      const r = Math.min(1, s / 1.1)
      Transform.getMutable(b.ring).scale = s < 1.1 && b.k >= 1 ? Vector3.create(10 + 150 * ease(r), 0.4 * (1 - r) + 0.05, 10 + 150 * ease(r)) : Vector3.Zero()
      // a burst of light, dying away
      LightSource.getMutable(b.light).intensity = b.k * (s < 0.1 ? 6e6 * (s / 0.1) : 6e6 * Math.max(0, 1 - (s - 0.1) / 1.6))
      if (now - b.t0 > LIFE_MS) {
        for (const e of b.parts) engine.removeEntity(e)
        booms.splice(i, 1)
      }
    }
  })
}
