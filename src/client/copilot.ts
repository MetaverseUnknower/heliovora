// The copilot: rides a wingmate's fighter (the pilot's pose, smoothed), sits at the turret behind the canopy, aims it
// all the way round and from well under the deck to nearly straight up with the mouse, and fires. The turret never fires by itself.
import { cutActive } from './riftCut'
import { WAKE_HITS } from '../shared/tuning'
import { brokenOf, burnLevel, tooCloseToStar } from '../shared/heat'
import { inAnArc } from './plasmaArcs'
import { engine } from '@dcl/sdk/ecs'
import { Color3, Quaternion } from '@dcl/sdk/math'
import { newFire, stepFire, FireState } from '../shared/fire'
import { fighterTraits } from '../shared/fighterTraits'
import { forward } from '../shared/flight'
import { gunnerCamera, turretAim } from '../shared/turret'
import { pitchFromMouse } from '../shared/settings'
import { ARENA } from '../shared/arena'
import { add, scale, sub, Vec3 } from '../shared/vec'
import { view } from './dark'
import { fleetModel, fleetPose } from './fleet'
import { aimAt, fire } from './guns'
import { rangeReadout } from '../shared/range'
import { t as say } from './lang'
import { hudState } from './hudState'
import { readInput } from './input'
import { bossView } from './me'
import { parkAvatar, placeCamera, TURRET_AT, useCamera } from './rig'
import { Transform } from '@dcl/sdk/ecs'

const DEG_PER_PX = 0.15
// the aim is held in the world (yaw, pitch: the world's; null until the first pose), the turret turning under it (yawRel,
// pitchRel: over the ship) as the pilot turns: shared/turret.ts turretAim
type Copilot = { id: number; yaw: number | null; pitch: number; yawRel: number; pitchRel: number; fire: FireState }
let c: Copilot | null = null
export const copilotState = () => c

export function startCopilot(id: number) {
  parkAvatar()
  useCamera(true)
  c = { id, yaw: null, pitch: 10, yawRel: 0, pitchRel: 10, fire: newFire() }
  hudState.mode = 'copilot'
}
let lastStarD: number | null = null
export function stopCopilot() {
  c = null
  hudState.warn = ''
  hudState.burn = 0
  hudState.inArc = false
  hudState.voice.tooClose = false
  lastStarD = null
  view.at = view.cam = view.look = null
}

/** A point on the fighter, from its own frame (x right, y up, z forward) to the world. */
function onFighter(p: { x: number; y: number; z: number; yaw: number; pitch: number }, local: Vec3): Vec3 {
  const fw = forward(p.yaw, p.pitch)
  const r = { x: Math.cos((p.yaw * Math.PI) / 180), y: 0, z: -Math.sin((p.yaw * Math.PI) / 180) }
  const up = { x: fw.y * r.z - fw.z * r.y, y: fw.z * r.x - fw.x * r.z, z: fw.x * r.y - fw.y * r.x }
  // fw × r is up for a level fighter (checked: yaw 0 gives (0, 1, 0))
  return add(add(add(p, scale(r, local.x)), scale(up, local.y)), scale(fw, local.z))
}

export function setupCopilot() {
  engine.addSystem((dt) => {
    if (!c || dt <= 0) return
    if (cutActive()) {
      hudState.warn = '' // everyone's watching a rift kamikaze (riftCut.ts): the turret holds
      return
    }
    const p = fleetPose(c.id)
    if (!p) return
    const i = readInput(hudState.phone)
    // the mouse (or keys) move the aim in the world; the turret turns under it as the pilot turns (playtest: "copilot
    // is pretty much unplayable because your cursor is moving relative to the ship")
    if (c.yaw === null) {
      c.yaw = p.yaw + c.yawRel
      c.pitch = p.pitch + c.pitchRel
    }
    const t = turretAim({ yaw: c.yaw, pitch: c.pitch }, p.yaw, p.pitch,
      (i.mouseDx + (hudState.phone ? i.keyYaw : i.roll) * 120 * dt / DEG_PER_PX) * DEG_PER_PX,
      // the mouse's up and down as the player set it (shared/settings.ts; the default, not inverted, is as it always was)
      (pitchFromMouse(i.mouseDy, hudState.invertY) + (hudState.phone ? i.keyPitch : i.thrust) * 90 * dt / DEG_PER_PX) * DEG_PER_PX)
    c.yaw = t.yaw // where you point
    c.pitch = t.pitch
    c.yawRel = t.yawRel
    c.pitchRel = t.pitchRel
    const aim = forward(t.aimYaw, t.aimPitch) // where the barrel points (it waits at its reach), and shots go
    const turret = onFighter(p, TURRET_AT)
    // off the line of sight on the deck's side, so the hull never sits in the crosshair (shared/turret.ts gunnerCamera)
    const gc = gunnerCamera(turret, aim, sub(onFighter(p, { x: 0, y: 1, z: 0 }), onFighter(p, { x: 0, y: 0, z: 0 })))
    const raw = gc.cam
    // keep the camera inside the scene, even at the arena's edge and ceiling
    const cam = { x: Math.max(1, Math.min(ARENA.sceneMax - 1, raw.x)), y: Math.max(1, Math.min(ARENA.ceilY + 5, raw.y)), z: Math.max(1, Math.min(ARENA.sceneMax - 1, raw.z)) }
    const look = add(turret, scale(aim, 40))
    placeCamera(cam, look, gc.up)
    view.at = { x: p.x, y: p.y, z: p.z, yaw: p.yaw + c.yawRel }
    view.cam = cam
    view.look = look
    // turn the turret model to match
    const m = fleetModel(c.id)
    if (m) Transform.getMutable(m.turret).rotation = Quaternion.fromEulerDegrees(-c.pitchRel, c.yawRel, 0)

    const shot = stepFire(c.fire, i.fire, i.fireHeld, dt, fighterTraits(c.id).fireInterval) // the ship's guns
    c.fire = shot.state
    if (shot.shoot) fire(add(turret, scale(aim, 1.6)), cam, look, p, Color3.create(1, 0.8, 0.3))

    // the hull you share burns: the haze and the crackle for the gunner too (shared/heat.ts burnLevel), full inside an arc
    const b = bossView()
    const awake = !!b && !b.dormant
    const dStar = Math.hypot(p.x - ARENA.center.x, p.y - ARENA.center.y, p.z - ARENA.center.z)
    hudState.inArc = awake && b!.phase >= 2 && inAnArc(p)
    // TOO CLOSE for the gunner too: their pilot diving at the star is their ship diving at it (closing speed from how
    // the fighter moved since last frame)
    const closing = lastStarD === null ? 0 : (lastStarD - dStar) / dt
    lastStarD = dStar
    const near = awake && tooCloseToStar(dStar, Math.max(0, closing), brokenOf(b!.hp / b!.maxHp))
    hudState.voice.tooClose = near
    hudState.burn = hudState.inArc ? 1 : burnLevel(dStar, awake ? brokenOf(b!.hp / b!.maxHp) : 0)
    const held = !!bossView()?.grabs.includes(c.id)
    hudState.held = false
    // while it sleeps, the gunner hears what the pilot does: shoot it awake, three shots (cues.ts)
    const asleep = b?.dormant ? say(rangeReadout(dStar).inRange ? 'wakeFire' : 'wakeRange', { n: b.stirs, of: WAKE_HITS }) : ''
    hudState.warn = held ? say('pilotCaught') : near ? say('tooClose') : bossView()?.open ? say('riftFire') : asleep
    hudState.warnTone = held || near ? 'danger' : 'go'
    const rr = rangeReadout(Math.hypot(p.x - ARENA.center.x, p.y - ARENA.center.y, p.z - ARENA.center.z))
    hudState.range = { inRange: rr.inRange, text: say(rr.key, { m: rr.m }) }
    hudState.aim = aimAt(add(turret, scale(aim, 1.6)), cam, look, p)
  })
}
