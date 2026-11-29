// The rift kamikaze's cutscene camera (pure; playtest: "a kamikaze hit in the rift ... shows everyone a cutscene"):
// close on the blast from beside the rift, then drawing back and round, the reeling star filling the frame.
import { ARENA } from './arena'
import { add, cross, len, norm, scale, sub, Vec3 } from './vec'

export function riftShot(at: Vec3, t: number): { pos: Vec3; look: Vec3 } {
  const C = ARENA.center
  const n = norm(sub(at, C)) // out of the rift
  const ref = Math.abs(n.y) > 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 }
  const side = norm(cross(n, ref))
  const up = norm(cross(side, n))
  // 0..1.2 s held close on the blast, then 3.3 s drawing back from 70 m to 190 m off the surface and round by 50°
  const u = Math.min(1, Math.max(0, (t - 1.2) / 3.3))
  const e = u * u * (3 - 2 * u)
  const away = 70 + 120 * e
  const ang = 0.55 + 0.9 * e
  const dir = add(scale(n, Math.cos(ang)), scale(side, Math.sin(ang)))
  const pos = add(add(at, scale(dir, away)), scale(up, 14 + 30 * e))
  // the camera keeps outside the corona whatever the angle
  const off = sub(pos, C)
  const minD = ARENA.coronaR + 25
  const safe = len(off) < minD ? add(C, scale(norm(off), minD)) : pos
  const look = t < 1.2 ? at : add(at, scale(sub(C, at), e))
  return { pos: safe, look }
}
