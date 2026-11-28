// The chase camera (pure): behind and above the fighter along its heading, looking 20 m ahead of it, eased so turns
// swing it round. Boosting pulls it a little further back. It never leaves the scene.
import { ARENA } from './arena'
import { forward } from './flight'
import { Pose } from './smooth'
import { CRUISE } from './tuning'
import { add, clamp, scale, Vec3 } from './vec'

export type Cam = { pos: Vec3; look: Vec3 }
export const BACK = 15
export const UP = 4
const AHEAD = 24
const PULL_PER_MS = 0.15

function inside(p: Vec3): Vec3 {
  return { x: clamp(p.x, 1, ARENA.sceneMax - 1), y: clamp(p.y, 1, ARENA.ceilY + 10), z: clamp(p.z, 1, ARENA.sceneMax - 1) }
}

export function chaseCam(prev: Cam | null, f: Pose, speed: number, dt: number): Cam {
  const fw = forward(f.yaw, f.pitch)
  const at = { x: f.x, y: f.y, z: f.z }
  const back = BACK + Math.max(0, speed - CRUISE) * PULL_PER_MS
  const wantPos = inside(add(add(at, scale(fw, -back)), { x: 0, y: UP, z: 0 }))
  const wantLook = add(at, scale(fw, AHEAD))
  if (!prev) return { pos: wantPos, look: wantLook }
  const e = (a: Vec3, b: Vec3, rate: number) => add(a, scale({ x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, Math.min(1, dt * rate)))
  return { pos: inside(e(prev.pos, wantPos, 4)), look: e(prev.look, wantLook, 8) }
}
