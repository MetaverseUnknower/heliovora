// The chase camera (pure): behind the fighter and above its own roof, looking ahead along its nose, rolling with it
// (six degrees of freedom), eased so turns swing it round. Boosting pulls it a little further back. It never leaves
// the scene.
import { ARENA } from './arena'
import { basisOf } from './flight'
import { Pose } from './smooth'
import { CRUISE } from './tuning'
import { add, clamp, dot, len, norm, scale, sub, Vec3 } from './vec'

/** off: where the camera sits relative to the ship (eased in the ship's company, so its motion never drags the
 *  camera into it: seen when flying tail-first after a flip). */
export type Cam = { pos: Vec3; look: Vec3; up: Vec3; off: Vec3 }
export const BACK = 15
export const UP = 4
const AHEAD = 24
const PULL_PER_MS = 0.15

function inside(p: Vec3): Vec3 {
  return { x: clamp(p.x, 1, ARENA.sceneMax - 1), y: clamp(p.y, 1, ARENA.ceilY + 5), z: clamp(p.z, 1, ARENA.sceneMax - 1) }
}

export function chaseCam(prev: Cam | null, f: Pose, speed: number, dt: number): Cam {
  const { fwd, up } = basisOf(f.yaw, f.pitch, f.bank)
  const at = { x: f.x, y: f.y, z: f.z }
  const back = BACK + Math.max(0, speed - CRUISE) * PULL_PER_MS
  const wantOff = add(scale(fwd, -back), scale(up, UP))
  const wantLook = add(at, scale(fwd, AHEAD))
  if (!prev) return { pos: inside(add(at, wantOff)), look: wantLook, up, off: wantOff }
  const e = (a: Vec3, b: Vec3, rate: number) => add(a, scale(sub(b, a), Math.min(1, dt * rate)))
  // the offset swings round the ship (never shorter than 85% of the way back), so turning, flipping or flying
  // tail-first can't bring the camera through the hull
  let off = e(prev.off, wantOff, 4)
  const min = 0.85 * Math.hypot(back, UP)
  const l = len(off)
  off = l < min ? scale(l > 1e-6 ? off : wantOff, min / Math.max(l, 1e-6)) : off
  const pos = inside(add(at, off))
  const look = e(prev.look, wantLook, 8)
  // the camera's up eases toward the ship's, kept square to where it looks
  const dir = norm(sub(look, pos))
  const u = e(prev.up, up, 6)
  return { pos, look, up: norm(sub(u, scale(dir, dot(u, dir)))), off }
}
