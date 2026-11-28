// The glare of the star's cracks (pure): a warm wash when you look straight into it once the cracks have opened (phase
// 2 on). Playtest, Nov 28: at 0.85 × weakness it greyed out the whole fight, since you always face what you shoot.
// The real blinding is the shafts' white-out (dark.ts); this is only a hint of the light behind the crust.
export const GLARE_MAX = 0.18

/** facing: dot(view direction, direction to the star); weakness 0..1; phase 1..3. */
export function glareFrom(facing: number, weakness: number, phase: number): number {
  if (phase < 2 || facing <= 0) return 0
  return Math.min(GLARE_MAX, Math.pow(facing, 24) * weakness * GLARE_MAX)
}
