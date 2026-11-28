// Aim assist for phones (pure): a thumbstick can't match a mouse on a 13 m rift from 300 m, so while it's open and
// nearly under the crosshair, the aim is pulled gently onto it. Stick inputs in the ship's own frame, capped so the
// thumb always wins.
import { TURN_RATE } from './tuning'
import { cross, dot, Vec3 } from './vec'

export const ASSIST_CONE_DEG = 10 // only within this of where you're pointing
export const ASSIST_MAX = 0.4 // of the full stick
const CLOSE_S = 0.25 // close the gap in about this long

/** fwd, up: the ship's frame; to: unit direction to the target. Returns yaw/pitch stick inputs (-1..1). */
export function aimAssist(fwd: Vec3, up: Vec3, to: Vec3): { yaw: number; pitch: number } {
  const ahead = dot(to, fwd)
  if (ahead <= 0) return { yaw: 0, pitch: 0 }
  const right = cross(up, fwd)
  const ex = (Math.atan2(dot(to, right), ahead) * 180) / Math.PI
  const ey = (Math.atan2(dot(to, up), ahead) * 180) / Math.PI
  if (Math.hypot(ex, ey) > ASSIST_CONE_DEG) return { yaw: 0, pitch: 0 }
  const k = 1 / (TURN_RATE * CLOSE_S)
  const c = (v: number) => Math.max(-ASSIST_MAX, Math.min(ASSIST_MAX, v * k))
  return { yaw: c(ex), pitch: c(ey) }
}
