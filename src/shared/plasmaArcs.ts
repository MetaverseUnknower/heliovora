// Plasma arcs (pure; playtest: "could we add huge plasma arcs that arc out from the cracks in the dyson sphere as it
// breaks apart?"): prominences looping out of the canopy's cracks, more and bigger the more broken it is. Looks only;
// the star's heat (heat.ts) is what hurts. Drawn by src/client/plasmaArcs.ts with tools/blender/plasma.py's loop.
import { brokenOf } from './heat'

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
