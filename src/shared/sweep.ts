// Two things moving in straight lines over one frame (a from a0 to a1, b from b0 to b1): how close do they get?
// Checking only the frame's end misses a fast flare that passes right through you between frames.
import { dot, len, sub, Vec3 } from './vec'

export function closestApproach(a0: Vec3, a1: Vec3, b0: Vec3, b1: Vec3): number {
  const p = sub(b0, a0) // where b is relative to a at the start
  const v = sub(sub(b1, a1), p) // how that changes over the frame
  const vv = dot(v, v)
  const t = vv < 1e-12 ? 0 : Math.max(0, Math.min(1, -dot(p, v) / vv))
  return len({ x: p.x + v.x * t, y: p.y + v.y * t, z: p.z + v.z * t })
}
