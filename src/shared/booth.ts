// The hangar's Flight Training booths (pure; playtest: "can we actually start the player in the carrier, and add little
// 'Flight Training' booths where they can enter the practice flight mode?"). Two booths at the back of the deck, either
// side of where you arrive; stand in one a moment and you're flying the practice ship round the sun. Coming back out of
// training you're still standing in it, so it waits until you've stepped out and in again.
import { ARENA } from './arena'
import { Vec3 } from './vec'

const MID = ARENA.sceneMax / 2
/** Where the booths stand (scene x, z) and which way they face (yaw, degrees from the bay toward +x): tucked into the
 *  hangar's back corners, turned 45° to face into the deck (playtest: "further into the corners and rotate them
 *  inward"); 3.1 m from both walls, so a 4 m booth turned 45° (2.83 m from its centre) clears them. */
export const BOOTHS = [
  { x: MID - 34 + 3.1, z: 4 + 3.1, yaw: 45 },
  { x: MID + 34 - 3.1, z: 4 + 3.1, yaw: -45 }
]
/** The way a booth faces (its opening), flat. */
export const boothFacing = (b: { yaw: number }) => ({ x: Math.sin((b.yaw * Math.PI) / 180), z: Math.cos((b.yaw * Math.PI) / 180) })
export const BOOTH_R = 1.6
export const BOOTH_DWELL_S = 0.6

export type Booth = { armed: boolean; at: number; since: number }
/** `armed` false: you start inside one (back from training), so it waits for you to leave it first. */
export const newBooth = (armed = true): Booth => ({ armed, at: -1, since: 0 })

/** The booth someone at p is standing in, or -1. */
export function boothAt(p: Vec3): number {
  if (p.y > 3) return -1
  return BOOTHS.findIndex((b) => Math.hypot(p.x - b.x, p.z - b.z) <= BOOTH_R)
}

export function boothStep(s: Booth, at: number, t: number): { state: Booth; enter: boolean } {
  if (at < 0) return { state: { armed: true, at: -1, since: t }, enter: false }
  if (at !== s.at) return { state: { ...s, at, since: t }, enter: false }
  if (s.armed && t - s.since >= BOOTH_DWELL_S) return { state: { ...s, armed: false }, enter: true }
  return { state: s, enter: false }
}
