// Plasma arcs (pure; playtest: "could we add huge plasma arcs that arc out from the cracks in the dyson sphere as it
// breaks apart?"): prominences looping out of the canopy's cracks, more and bigger the more broken it is. Looks only;
// the star's heat (heat.ts) is what hurts. Drawn by src/client/plasmaArcs.ts with tools/blender/plasma.py's loop.
import { brokenOf } from './heat'
import { add, dot, len, scale, sub, Vec3 } from './vec'

/** The most shown at once (the burst on the killing blow). */
export const ARC_MAX = 12

/** How many loops should be up now: none while the canopy holds (asleep, phase 1), a few once it cracks, more as it
 *  breaks apart, all of them as it bursts. */
export function arcTarget(s: { dormant: boolean; phase: number; hpFrac: number; dying: boolean }): number {
  if (s.dying) return ARC_MAX
  if (s.dormant || s.phase < 2) return 0
  const n = 2 + Math.round(6 * brokenOf(s.hpFrac)) + (s.phase >= 3 ? 1 : 0)
  return Math.min(ARC_MAX - 3, n)
}

/** Foot-to-foot span (m; the star's radius is 41): bigger as it breaks; `r` 0..1 varies each one. */
export const arcSpan = (broken: number, r: number) => (14 + 22 * Math.min(1, broken)) * (0.8 + 0.5 * r)

/** Height, 0..1 of full, `age` seconds into a `life`: it surges up (the first 15%), holds, drains away (the last 35%). */
export function arcHeight(age: number, life: number): number {
  if (age <= 0 || age >= life) return 0
  const u = age / life
  if (u < 0.15) {
    const k = u / 0.15
    return 1 - (1 - k) * (1 - k)
  }
  if (u > 0.65) {
    const k = (1 - u) / 0.35
    return k * k
  }
  return 1
}

/** The loop's centre line in its own space, foot to foot (n + 1 points): tools/blender/plasma.py's path, Blender's
 *  (x, y, z) taken to the scene's (x, z, -y), so it rises along +y with its feet at x ±0.5. Keep in step with it. */
export function arcPath(n: number): Vec3[] {
  const pts: Vec3[] = []
  for (let i = 0; i <= n; i++) {
    const a = (Math.PI * i) / n
    const x = -0.5 * Math.cos(a) + 0.05 * Math.sin(3 * a)
    const up = 0.8 * Math.pow(Math.sin(a), 0.85) * (1 + 0.08 * Math.sin(4 * a + 0.7)) - 0.04
    const y = 0.09 * Math.sin(2 * a) + 0.04 * Math.sin(5 * a)
    pts.push({ x, y: up, z: -y })
  }
  return pts
}

/** Whether p is inside a loop `span` metres across whose centre line is `pts` (in the scene): within its glowing sheath
 *  plus room for the fighter, 3 m at the least. */
export function inArc(p: Vec3, pts: Vec3[], span: number): boolean {
  const r = Math.max(3, 0.09 * span)
  for (let i = 1; i < pts.length; i++) if (segDist(p, pts[i - 1], pts[i]) < r) return true
  return false
}

function segDist(p: Vec3, a: Vec3, b: Vec3): number {
  const ab = sub(b, a)
  const l2 = dot(ab, ab)
  const t = l2 > 0 ? Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2)) : 0
  return len(sub(p, add(a, scale(ab, t))))
}
