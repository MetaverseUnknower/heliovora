// Guns hit by ray against spheres (the star, its rift, the segments of a tendril): no physics needed.
import { dot, sub, Vec3 } from './vec'

export type Sphere = { id: string; c: Vec3; r: number }

/** The nearest sphere the ray from `origin` along unit `dir` enters within `range`, or null. */
export function rayHit(origin: Vec3, dir: Vec3, spheres: Sphere[], range: number): string | null {
  let best: string | null = null
  let bestT = Infinity
  for (const s of spheres) {
    const oc = sub(origin, s.c)
    const b = dot(oc, dir)
    const c = dot(oc, oc) - s.r * s.r
    const disc = b * b - c
    if (disc < 0) continue
    const sq = Math.sqrt(disc)
    let t = -b - sq
    if (t < 0) t = -b + sq // inside it
    if (t < 0 || t > range || t >= bestT) continue
    bestT = t
    best = s.id
  }
  return best
}
