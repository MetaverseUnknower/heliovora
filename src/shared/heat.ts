// The star's heat (pure; playtest: "i should start getting hurt if I'm close to the sun depending on how much it's broken
// out of the Heliovora"). Sealed, the canopy holds its star's heat in; as it breaks open, heat pours out through the
// rents, reaching further and burning harder. The server applies it (run.ts tick); the cockpit warns of it (too close).
import { ARENA } from './arena'

/** Hull a second at the surface of a star whose canopy is all but gone. */
export const HEAT_MAX = 12
const surface = (d: number) => d - ARENA.starR * 1.05

/** How far above the surface its heat reaches (m), by how broken the canopy is (0 sealed .. 1 gone). */
export const heatReach = (broken: number) => (broken <= 0 ? 0 : 10 + 50 * Math.min(1, broken))

/** Hull lost a second at `d` from the star's centre. */
export function heatDps(d: number, broken: number): number {
  const reach = heatReach(broken)
  const s = surface(d)
  if (reach <= 0 || s >= reach) return 0
  const k = 1 - Math.max(0, s) / reach
  return HEAT_MAX * Math.min(1, broken) * k * k
}

/** The cockpit's "too close": 60 m above the surface even coasting, about three seconds out diving in fast
 *  (`closing` m/s toward it), and anywhere its heat can reach (playtest: it came too late, at 36 m). */
export function tooCloseToStar(d: number, closing: number, broken: number): boolean {
  return surface(d) < Math.max(60, closing * 3, heatReach(broken))
}

/** How broken open the canopy is (0..1) from the star's health left (0..1): sealed until it has lost 15% (a scratch lets
 *  no heat out), then opening as it falls. */
export const brokenOf = (hpFrac: number) => Math.max(0, Math.min(1, (1 - hpFrac - 0.15) / 0.85))

/** How hard the cockpit shows and sounds the burn, 0..1 (the heat haze, the crackle): with the heat itself, or from the
 *  edge of the corona's glow (1.4 of its radius) to the corona. The same for pilot and copilot. */
export function burnLevel(d: number, broken: number): number {
  const corona = Math.max(0, Math.min(1, (ARENA.coronaR * 1.4 - d) / (ARENA.coronaR * 0.4)))
  return Math.max(Math.min(1, heatDps(d, broken) / 8), corona)
}
