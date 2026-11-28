// The splash (pure): on arrival the camera circles out in space, the star near and the carrier's lights beyond it, while
// you pick a language; then the briefing (story and controls, in your language), then the carrier's deck (playtest:
// "start with a splash page where they choose their language and can see the carrier and the star, camera kinda
// orbiting out there in space").
import { ARENA } from './arena'
import { HANGAR } from './formation'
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

export type SplashState = { stage: 'language' | 'briefing' | 'done'; lang: Lang }
export type SplashEvent = { kind: 'pick'; lang: Lang } | { kind: 'continue' } | { kind: 'replay' }

export function splashStep(s: SplashState, e: SplashEvent): SplashState {
  if (e.kind === 'pick') return { stage: 'briefing', lang: e.lang }
  if (e.kind === 'continue') return { ...s, stage: 'done' }
  return { ...s, stage: 'briefing' }
}
