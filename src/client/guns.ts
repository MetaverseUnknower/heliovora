// Firing: a bolt flies along the aim; the shot is judged here by ray against the star, its rift and any tendril, and
// reported to the server, which applies it. The shooter sees a spark: bright in the open rift, a dull glance off
// the crust, a snap of light on a tendril.
import { engine, Entity, Material, MeshRenderer, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { crosshairShot, Sphere } from '../shared/aim'
import { ARENA } from '../shared/arena'
import { GUN_RANGE, HIT_RANGE } from '../shared/tuning'
import { add, dist, lerp, scale, Vec3 } from '../shared/vec'
import { hudState } from './hudState'
import { sfx, SFX } from './audio'
import { bossView } from './me'
import { send } from './net'
import { starParts, tendrilLines } from './starView'

const RANGE = GUN_RANGE
type Bolt = { e: Entity; from: Vec3; dir: Vec3; t: number; len: number }
const bolts: Bolt[] = []
const sparks: { e: Entity; t: number }[] = []

function targets(): Sphere[] {
  const out: Sphere[] = []
  const rim = Transform.getOrNull(starParts.rim)
  if (rim && rim.scale.x > 0) out.push({ id: 'core', c: rim.position, r: ARENA.starR * 0.32 })
  for (const [id, l] of tendrilLines)
    for (let k = 1; k <= 6; k++) out.push({ id: `t${id}`, c: lerp(l.a, l.b, k / 6), r: 3 })
  out.push({ id: 'star', c: ARENA.center, r: ARENA.starR * 1.03 })
  return out
}

function spark(at: Vec3, color: Color3, size: number) {
  const e = engine.addEntity()
  Transform.create(e, { position: Vector3.create(at.x, at.y, at.z), scale: Vector3.create(size, size, size) })
  MeshRenderer.setSphere(e)
  Material.setPbrMaterial(e, { albedoColor: Color4.create(color.r, color.g, color.b, 1), emissiveColor: color, emissiveIntensity: 8 })
  sparks.push({ e, t: 0 })
}

/** Fire one shot from `origin` (the gun) at whatever is under the crosshair: the camera's line of sight, cam → look.
 *  `from` is where the shooter's fighter is (the server checks range). */
/** A practice shot (the splash's flight simulator): the same bolt and sound, nothing to hit, nothing sent. */
export function fireLocal(origin: Vec3, cam: Vec3, look: Vec3, color: Color3) {
  const shot = crosshairShot(cam, look, origin, [], RANGE)
  const e = engine.addEntity()
  Transform.create(e, { position: Vector3.create(origin.x, origin.y, origin.z), rotation: Quaternion.fromToRotation(Vector3.Up(), Vector3.create(shot.dir.x, shot.dir.y, shot.dir.z)), scale: Vector3.create(1, 4, 1) })
  MeshRenderer.setCylinder(e, 0.08, 0.08)
  Material.setPbrMaterial(e, { albedoColor: Color4.create(color.r, color.g, color.b, 1), emissiveColor: color, emissiveIntensity: 10 })
  bolts.push({ e, from: origin, dir: shot.dir, t: 0, len: dist(shot.point, origin) })
  sfx(SFX.laser, 0.35)
}

export function fire(origin: Vec3, cam: Vec3, look: Vec3, from: Vec3, color: Color3) {
  const shot = crosshairShot(cam, look, origin, targets(), RANGE)
  const dir = shot.dir
  const e = engine.addEntity()
  Transform.create(e, { position: Vector3.create(origin.x, origin.y, origin.z), rotation: Quaternion.fromToRotation(Vector3.Up(), Vector3.create(dir.x, dir.y, dir.z)), scale: Vector3.create(1, 4, 1) })
  MeshRenderer.setCylinder(e, 0.08, 0.08)
  Material.setPbrMaterial(e, { albedoColor: Color4.create(color.r, color.g, color.b, 1), emissiveColor: color, emissiveIntensity: 10 })
  const hit = shot.hit
  const len = dist(shot.point, origin)
  bolts.push({ e, from: origin, dir, t: 0, len })
  sfx(SFX.laser, 0.35)
  if (!hit || dist(from, ARENA.center) > HIT_RANGE) return
  const at = add(origin, scale(dir, len))
  const b = bossView()
  if (hit === 'core') {
    send({ kind: 'hit', target: 'core', from })
    if (b?.open) {
      spark(at, Color3.create(1, 0.9, 0.6), 2.2)
      hudState.hitFlashUntil = Date.now() + 120
      sfx('fx_crit', 0.75) // critical: into the open rift
    } else {
      spark(at, Color3.create(0.6, 0.3, 0.9), 0.8)
      sfx('fx_hit', 0.45)
    }
  } else if (hit === 'star') {
    send({ kind: 'hit', target: 'star', from })
    spark(at, Color3.create(0.5, 0.25, 0.7), 0.7)
    sfx('fx_hit', 0.45)
  } else {
    send({ kind: 'hit', target: { tendril: Number(hit.slice(1)) }, from })
    spark(at, Color3.create(1, 0.6, 1), 1.4)
    sfx('fx_hit', 0.6)
  }
}

/** What a shot from `origin` would hit right now (for the crosshair's colour): 'rift' only when it's open and the
 *  shooter is in range for the hit to count. */
export function aimAt(origin: Vec3, cam: Vec3, look: Vec3, from: Vec3): 'rift' | 'star' | 'none' {
  if (dist(from, ARENA.center) > HIT_RANGE) return 'none'
  const hit = crosshairShot(cam, look, origin, targets(), RANGE).hit
  if (hit === 'core') return bossView()?.open ? 'rift' : 'star'
  return hit === 'star' ? 'star' : 'none'
}

export function setupGuns() {
  engine.addSystem((dt) => {
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i]
      b.t += dt
      const d = b.t * 320
      if (d > b.len) {
        engine.removeEntity(b.e)
        bolts.splice(i, 1)
        continue
      }
      const p = add(b.from, scale(b.dir, d))
      Transform.getMutable(b.e).position = Vector3.create(p.x, p.y, p.z)
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]
      s.t += dt
      if (s.t > 0.25) {
        engine.removeEntity(s.e)
        sparks.splice(i, 1)
      } else {
        const t = Transform.getMutable(s.e)
        t.scale = Vector3.scale(t.scale, 1 + dt * 4)
      }
    }
  })
}
