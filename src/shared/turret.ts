// The copilot's turret (pure): it turns all the way round, and reaches from well under the fighter's deck to nearly
// straight up (playtest: "can't aim down"; the design's first reach was the upper half only).
import { Vec3 } from './vec'

export const TURRET_PITCH = { min: -75, max: 85 }

export function clampTurret(yawRel: number, pitch: number): { yawRel: number; pitch: number } {
  const y = ((((yawRel + 180) % 360) + 360) % 360) - 180
  return { yawRel: y, pitch: Math.max(TURRET_PITCH.min, Math.min(TURRET_PITCH.max, pitch)) }
}

/** The turret's aim, held in the world (playtest: "copilot is pretty much unplayable because your cursor is moving
 *  relative to the ship"): the mouse moves where you point (`yaw`/`pitch`, the world's); the barrel turns under it as
 *  the ship turns (`yawRel`/`pitchRel`, over the deck), and when the ship puts that point out of its reach the barrel
 *  waits at its limit (`aimYaw`/`aimPitch`: where it points and shots go) while your point stays where it was, so it
 *  comes back when the ship does (playtest: "aim gets dragged once you can't aim further"). Your own input stops at
 *  the limit: pushing further past it moves nothing. */
export type TurretAim = { yaw: number; pitch: number; yawRel: number; pitchRel: number; aimYaw: number; aimPitch: number }
const RAD = Math.PI / 180
/** A world direction (yaw, pitch) over a ship at (shipYaw, shipPitch), in the ship's own frame: rotate by -shipYaw
 *  about y, then +shipPitch about x (the frame forward(shipYaw, shipPitch) / onFighter build). */
function toShip(yaw: number, pitch: number, shipYaw: number, shipPitch: number): { yaw: number; pitch: number } {
  const cp = Math.cos(pitch * RAD)
  let x = Math.sin(yaw * RAD) * cp, y = Math.sin(pitch * RAD), z = Math.cos(yaw * RAD) * cp
  const cy = Math.cos(-shipYaw * RAD), sy = Math.sin(-shipYaw * RAD)
  ;[x, z] = [cy * x + sy * z, -sy * x + cy * z]
  const c = Math.cos(shipPitch * RAD), s = Math.sin(shipPitch * RAD)
  ;[y, z] = [c * y - s * z, s * y + c * z]
  return { yaw: Math.atan2(x, z) / RAD, pitch: Math.asin(Math.max(-1, Math.min(1, y))) / RAD }
}
/** The inverse: a direction in the ship's frame, back to the world's yaw and pitch. */
function toWorld(yawRel: number, pitchRel: number, shipYaw: number, shipPitch: number): { yaw: number; pitch: number } {
  const cp = Math.cos(pitchRel * RAD)
  let x = Math.sin(yawRel * RAD) * cp, y = Math.sin(pitchRel * RAD), z = Math.cos(yawRel * RAD) * cp
  const c = Math.cos(-shipPitch * RAD), s = Math.sin(-shipPitch * RAD)
  ;[y, z] = [c * y - s * z, s * y + c * z]
  const cy = Math.cos(shipYaw * RAD), sy = Math.sin(shipYaw * RAD)
  ;[x, z] = [cy * x + sy * z, -sy * x + cy * z]
  return { yaw: Math.atan2(x, z) / RAD, pitch: Math.asin(Math.max(-1, Math.min(1, y))) / RAD }
}
/** How far (degrees) a world direction is from the nearest the barrel can reach over this ship: 0 within reach. */
function beyond(yaw: number, pitch: number, shipYaw: number, shipPitch: number): number {
  const rel = toShip(yaw, pitch, shipYaw, shipPitch)
  const b = clampTurret(rel.yaw, rel.pitch)
  const w = toWorld(b.yawRel, b.pitch, shipYaw, shipPitch)
  const f = (y: number, p: number) => [Math.sin(y * RAD) * Math.cos(p * RAD), Math.sin(p * RAD), Math.cos(y * RAD) * Math.cos(p * RAD)]
  const u = f(yaw, pitch), v = f(w.yaw, w.pitch)
  return Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]))) / RAD
}
export function turretAim(prev: { yaw: number; pitch: number }, shipYaw: number, shipPitch: number, dYaw: number, dPitch: number): TurretAim {
  let yaw = prev.yaw + dYaw
  let pitch = Math.max(-89.9, Math.min(89.9, prev.pitch + dPitch))
  // its reach is measured over the deck, in the ship's own frame
  const was = toShip(prev.yaw, prev.pitch, shipYaw, shipPitch).pitch
  const now = toShip(yaw, pitch, shipYaw, shipPitch)
  const out = (p: number) => p < TURRET_PITCH.min || p > TURRET_PITCH.max
  if (dPitch !== 0 && out(now.pitch)) {
    // your own push past its reach: stop at the limit, or, already past it (the ship moved), go no further
    if (!out(was)) {
      const lim = toWorld(now.yaw, Math.max(TURRET_PITCH.min, Math.min(TURRET_PITCH.max, now.pitch)), shipYaw, shipPitch)
      yaw = lim.yaw
      pitch = lim.pitch
    } else if (beyond(yaw, pitch, shipYaw, shipPitch) > beyond(prev.yaw, prev.pitch, shipYaw, shipPitch)) pitch = prev.pitch
  }
  const rel = toShip(yaw, pitch, shipYaw, shipPitch)
  const b = clampTurret(rel.yaw, rel.pitch)
  const aim = toWorld(b.yawRel, b.pitch, shipYaw, shipPitch)
  return { yaw, pitch, yawRel: b.yawRel, pitchRel: b.pitch, aimYaw: aim.yaw, aimPitch: aim.pitch }
}

/** The gunner's camera: 8 m back along the aim and 7 m off it, toward the deck's side (`deckUp`: the fighter's up,
 *  unbanked, as the aim is). Checked against every fighter model, across every aim from 75 below the deck to 85 above
 *  and every bank and roll, the hull never comes between it and the crosshair (the old 12 m back, 4 m world-up camera
 *  looked through the hull in about half of them). Its up is that same offset, never along the view, so looking
 *  straight down can't flip it. */
export const GUNNER_BACK = 8
export const GUNNER_OFF = 7
export function gunnerCamera(turret: Vec3, aim: Vec3, deckUp: Vec3): { cam: Vec3; up: Vec3 } {
  const k = deckUp.x * aim.x + deckUp.y * aim.y + deckUp.z * aim.z
  let n = { x: deckUp.x - aim.x * k, y: deckUp.y - aim.y * k, z: deckUp.z - aim.z * k }
  const l = Math.hypot(n.x, n.y, n.z)
  // (aim along the deck's normal can't happen: the reach stops 5 short of straight up and 15 short of straight down)
  n = l > 1e-6 ? { x: n.x / l, y: n.y / l, z: n.z / l } : { x: 0, y: 0, z: 1 }
  const cam = {
    x: turret.x - aim.x * GUNNER_BACK + n.x * GUNNER_OFF,
    y: turret.y - aim.y * GUNNER_BACK + n.y * GUNNER_OFF,
    z: turret.z - aim.z * GUNNER_BACK + n.z * GUNNER_OFF
  }
  return { cam, up: n }
}
