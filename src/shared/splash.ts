// The splash (pure): on arrival the camera circles out in space, the star near and the carrier's lights beyond it, while
// you pick a language; then the briefing (story and controls, in your language), then the carrier's deck (playtest:
// "start with a splash page where they choose their language and can see the carrier and the star, camera kinda
// orbiting out there in space").
import { ARENA } from './arena'
import { BAY, HANGAR } from './formation'
import { Lang } from './i18n'
import { add, scale, sub, Vec3 } from './vec'

export const ORBIT_S = 120 // one loop round the star
const R = 330
const RISE = 50
const CARRIER: Vec3 = { x: (HANGAR.x0 + HANGAR.x1) / 2, y: 8, z: (HANGAR.z0 + HANGAR.z1) / 2 }

/** Where the camera is, and what it looks at, t seconds into the splash: a slow circle round the star, looking just
 *  off it toward the carrier, so from the far side the carrier's lights line up beyond the star. */
export function splashOrbit(t: number): { pos: Vec3; look: Vec3 } {
  const C = ARENA.center
  const a = ((t % ORBIT_S) / ORBIT_S) * Math.PI * 2
  const pos = { x: C.x + Math.sin(a) * R, y: C.y + RISE, z: C.z + Math.cos(a) * R }
  return { pos, look: add(C, scale(sub(CARRIER, C), 0.12)) }
}

// Then practice: your own fighter, alone, in endless space, with the keyboard lighting up as you press (playtest:
// "make the loading splash be a ship flying simulator that lets you get the hang of the controls").
export type SplashState = { stage: 'language' | 'practice' | 'briefing' | 'done'; lang: Lang }
export type SplashEvent =
  | { kind: 'pick'; lang: Lang }
  | { kind: 'briefing' }
  | { kind: 'back' }
  | { kind: 'continue' }
  | { kind: 'replay' }

export function splashStep(s: SplashState, e: SplashEvent): SplashState {
  switch (e.kind) {
    case 'pick':
      return { stage: 'practice', lang: e.lang }
    case 'briefing':
      return { ...s, stage: 'briefing' }
    case 'back':
    case 'replay':
      return { ...s, stage: 'practice' }
    case 'continue':
      return { ...s, stage: 'done' }
  }
}

/** Endless space for practice: near the arena's edge you come back in on the opposite side (same height, same
 *  heading); the arena's own push-back never gets a say, except on the way to the carrier (below). */
export function wrapPractice(p: Vec3): Vec3 {
  const C = ARENA.center
  // never on the way to the carrier: it sits at the arena's edge, low, so its approach crossed both wraps (playtest:
  // "it keeps moving me before i can actually get to the carrier"); there the arena's own push-back does the job
  if (Math.hypot(p.x - RING.c.x, p.y - RING.c.y, p.z - RING.c.z) < RING_CLEAR) return p
  let q = p
  const d = Math.hypot(p.x - C.x, p.y - C.y, p.z - C.z)
  // in on the opposite side, a fixed 30 m further in than you went out (a ratio drifted with the arena's size)
  const k = (d - 30) / Math.max(d, 1)
  if (d > ARENA.radius - 30) q = { x: C.x - (p.x - C.x) * k, y: p.y, z: C.z - (p.z - C.z) * k }
  // no vertical wrap: it threw anyone flying low (down by the bay) to the ceiling; the floor and ceiling hold you
  return q
}

/** The ring in front of the carrier's bay: fly through it to prove you're ready (playtest: "let them fly to the
 *  carrier during their flight as a way to prove they are ready"). Facing north, out over the dark. */
export const RING = { c: { x: (BAY.x0 + BAY.x1) / 2, y: 30, z: BAY.z + 40 }, r: 12 }
const RING_CLEAR = 260 // no wrapping this close to it

/** Did the ship's path from a to b pass through the ring (either way)? */
export function throughRing(a: Vec3, b: Vec3): boolean {
  const da = a.z - RING.c.z
  const db = b.z - RING.c.z
  if (da === db || da * db > 0) return false
  const u = da / (da - db)
  const x = a.x + (b.x - a.x) * u
  const y = a.y + (b.y - a.y) * u
  return Math.hypot(x - RING.c.x, y - RING.c.y) <= RING.r
}
