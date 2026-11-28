// The carrier (pure): a giant starship lying east–west along the scene's south edge, the hangar one section of its
// north flank (tools/blender/carrier.py builds it from the same numbers). Its hull is solid to fighters. Once the
// squadron is out it leaves: a moment's hold, its engines flare, it pulls away east and jumps out in a flash. When
// someone needs it (shot down and waiting to relaunch, the fight over) it jumps back in.
import { ARENA } from './arena'
import { Vec3 } from './vec'

const MID = ARENA.sceneMax / 2
type Box = { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
/** The hull as boxes, generous where the model tapers (the bow, the engines). */
export const HULL: Box[] = [
  { x0: MID - 220, x1: MID + 220, y0: 0, y1: 34, z0: 0, z1: 57 }, // the body (with its armour skirts)
  { x0: MID - 297, x1: MID - 220, y0: 0, y1: 36, z0: 2, z1: 52 }, // the stern and its four engines
  { x0: MID + 220, x1: MID + 355, y0: 0, y1: 34, z0: 0, z1: 54 }, // the bow and its prow
  { x0: MID - 180, x1: MID + 180, y0: 34, y1: 48.5, z0: 6, z1: 42 }, // the upper deck
  { x0: MID - 63, x1: MID - 11, y0: 46, y1: 88, z0: 5, z1: 35 } // the command tower and its masts
]
/** A fighter's half-size: how far it keeps from the plating. */
const MARGIN = 3

const within = (p: Vec3, b: Box) =>
  p.x > b.x0 - MARGIN && p.x < b.x1 + MARGIN && p.y > b.y0 - MARGIN && p.y < b.y1 + MARGIN && p.z > b.z0 - MARGIN && p.z < b.z1 + MARGIN

export function insideHull(p: Vec3): boolean {
  return HULL.some((b) => within(p, b))
}

/** Out through the nearest open face: up, north (toward the star), east or west (never south or down: the scene's edge). */
export function pushOutOfHull(p: Vec3): Vec3 {
  let q = p
  for (let k = 0; k < 4; k++) {
    const b = HULL.find((h) => within(q, h))
    if (!b) return q
    const exits: [number, Vec3][] = [
      [b.y1 + MARGIN - q.y, { ...q, y: b.y1 + MARGIN + 0.01 }],
      [b.z1 + MARGIN - q.z, { ...q, z: b.z1 + MARGIN + 0.01 }],
      [b.x1 + MARGIN - q.x, { ...q, x: b.x1 + MARGIN + 0.01 }],
      [q.x - (b.x0 - MARGIN), { ...q, x: b.x0 - MARGIN - 0.01 }]
    ]
    q = exits.sort((a, c) => a[0] - c[0])[0][1]
  }
  return q
}

// ---- leaving and coming back
export type CarrierMode = 'home' | 'leaving' | 'gone' | 'arriving'
export type Carrier = { mode: CarrierMode; t: number; away: number }
/** How long it waits after nobody needs it (a relaunched fighter is clear of the bay by then). */
export const HOLD_S = 4
/** Engines flaring, then pulling away, then the jump: hidden at JUMP_S, the flash fading by LEAVE_S. */
const BURN_S = 2.5
const JUMP_S = 6
export const LEAVE_S = 6.6
const ARRIVE_S = 1.2
/** Its pull east (m/s²): at JUMP_S it's 122 m along, its prow still inside the scene. */
const PULL = 20

export const newCarrier = (): Carrier => ({ mode: 'home', t: 0, away: 0 })

/** Seconds after the star is saved that the carrier jumps back in for the squadron (the win's last shot, launch.ts). */
export const RETURN_S = 9

/** Whether your view needs the carrier home. `seat` is your fighter's state (undefined: you're on the deck, where it
 *  never moves); `sinceWon` counts from the star's fall. Out flying in the fight, no; shot down, yes (it holds for
 *  your relaunch); the star saved, once it's had its moment (spec: "the squadron returns to the carrier"). */
export function carrierWanted(seat: string | undefined, phase: string, sinceWon: number): boolean {
  if (seat !== 'flying') return true
  if (phase === 'fighting') return false
  if (phase === 'won') return sinceWon >= RETURN_S
  return true
}

/** One step: `wantHome` while anyone's view needs it (on the deck, shot down, the fight over). */
export function carrierStep(s: Carrier, wantHome: boolean, dt: number): Carrier {
  const t = s.t + dt
  switch (s.mode) {
    case 'home': {
      const away = wantHome ? 0 : s.away + dt
      return away >= HOLD_S ? { mode: 'leaving', t: 0, away: 0 } : { mode: 'home', t, away }
    }
    case 'leaving':
      // a jump once started finishes; then straight back if it's wanted
      if (t < LEAVE_S) return { ...s, t }
      return wantHome ? { mode: 'arriving', t: 0, away: 0 } : { mode: 'gone', t: 0, away: 0 }
    case 'gone':
      return wantHome ? { mode: 'arriving', t: 0, away: 0 } : { ...s, t }
    case 'arriving':
      return t >= ARRIVE_S ? { mode: 'home', t: 0, away: 0 } : { ...s, t }
  }
}

/** Where it is: `dx` east of home, `squash` its height and depth (1, or collapsing to a line as it jumps), `burn` its
 *  engines (0..1), `flash` the jump's flash (0..1). */
export type CarrierPose = { dx: number; squash: number; burn: number; flash: number; visible: boolean }

const tri = (t: number, a: number, peak: number, b: number) => (t <= a || t >= b ? 0 : t < peak ? (t - a) / (peak - a) : (b - t) / (b - peak))
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

export function carrierPose(s: Carrier): CarrierPose {
  const t = s.t
  switch (s.mode) {
    case 'home':
      return { dx: 0, squash: 1, burn: 0.25, flash: 0, visible: true }
    case 'leaving': {
      const m = Math.max(0, Math.min(t, JUMP_S) - BURN_S)
      return {
        dx: 0.5 * PULL * m * m,
        squash: t < JUMP_S - 0.4 ? 1 : Math.max(0.02, (JUMP_S - t) / 0.4),
        burn: 0.25 + 0.75 * clamp01(t / BURN_S),
        flash: tri(t, JUMP_S - 0.3, JUMP_S, LEAVE_S),
        visible: t < JUMP_S
      }
    }
    case 'gone':
      return { dx: 0, squash: 0.02, burn: 0, flash: 0, visible: false }
    case 'arriving': {
      const u = clamp01(t / ARRIVE_S)
      return {
        dx: 40 * (1 - u) * (1 - u),
        squash: Math.max(0.02, clamp01(t / 0.35)),
        burn: 0.6 * (1 - u) + 0.25,
        flash: t < 0.6 ? 1 - t / 0.6 : 0,
        visible: true
      }
    }
  }
}
