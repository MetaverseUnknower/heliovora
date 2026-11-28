// Guns hit by ray against spheres (the star, its rift, the segments of a tendril): no physics needed.
import { add, dist, dot, norm, scale, sub, Vec3 } from './vec'

export type Sphere = { id: string; c: Vec3; r: number }

function nearest(origin: Vec3, dir: Vec3, spheres: Sphere[], range: number): { id: string; t: number } | null {
  let best: { id: string; t: number } | null = null
  for (const s of spheres) {
    const oc = sub(origin, s.c)
    const b = dot(oc, dir)
    const c = dot(oc, oc) - s.r * s.r
    const disc = b * b - c
    if (disc < 0) continue
    const sq = Math.sqrt(disc)
    let t = -b - sq
    if (t < 0) t = -b + sq // inside it
    if (t < 0 || t > range || (best && t >= best.t)) continue
    best = { id: s.id, t }
  }
  return best
}

/** The nearest sphere the ray from `origin` along unit `dir` enters within `range`, or null. */
export function rayHit(origin: Vec3, dir: Vec3, spheres: Sphere[], range: number): string | null {
  return nearest(origin, dir, spheres, range)?.id ?? null
}

/** A shot that goes where the crosshair is: judged along the camera's line of sight (cam → look), drawn from the ship
 *  to that point. `range` counts from the ship. Returns what it hit (or null), where the bolt ends, and its direction. */
export function crosshairShot(cam: Vec3, look: Vec3, ship: Vec3, spheres: Sphere[], range: number) {
  const sight = norm(sub(look, cam))
  const reach = range + dist(cam, ship)
  const n = nearest(cam, sight, spheres, reach)
  const end = add(cam, scale(sight, n ? n.t : reach))
  const hit = n && dist(end, ship) <= range ? n.id : null
  const point = hit ? end : add(ship, scale(norm(sub(end, ship)), range))
  return { hit, point, dir: norm(sub(point, ship)) }
}
