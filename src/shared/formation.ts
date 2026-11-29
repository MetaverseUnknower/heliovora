// The carrier and the launch (pure). The hangar deck sits on the scene's south edge at ground level, its bay open to
// the north, toward the star. Four fighters wait in a row; at launch each flies a smooth curve out through the bay and
// up into a V formation facing the star.
import { ARENA } from './arena'
import { inMuseum, inShowcase } from './museum'
import { LAUNCH_S } from './tuning'
import { add, scale, Vec3 } from './vec'

const MID = ARENA.sceneMax / 2
/** The hangar's inside: x0..x1, z0..z1, floor 0, ceiling `top`; the bay is its north wall. */
export const HANGAR = { x0: MID - 34, x1: MID + 34, z0: 4, z1: 48, top: 14 }
export const BAY = { z: HANGAR.z1, x0: MID - 30, x1: MID + 30, top: 12 }
/** Where avatars arrive, at the back of the deck, facing the bay. */
export const SPAWN = { x: MID, y: 0.1, z: 10 }
/** Inside the hangar (a metre's slack on the walls, up to just under the ceiling). Anywhere else the stock sky shows. */
export function onDeck(p: Vec3): boolean {
  // the museum through the east doorway counts as aboard (shared/museum.ts)
  if (inMuseum(p) || inShowcase(p)) return true
  return p.x > HANGAR.x0 - 1 && p.x < HANGAR.x1 + 1 && p.z > HANGAR.z0 - 1 && p.z < HANGAR.z1 + 1 && p.y > -1 && p.y < HANGAR.top - 1
}
// five abreast, 12.5 m apart: their X-wings (8.9 m across) clear each other and the bay's edges
export const HANGAR_SPOTS: Vec3[] = [0, 1, 2, 3, 4].map((i) => ({ x: MID - 25 + i * 12.5, y: 1.6, z: 28 }))
/** Each fighter's pads on the deck: the pilot's 3.2 m to its left, the copilot's to its right, 9 m in front of it. */
export const padSpot = (fighter: number, seat: 'pilot' | 'copilot') => ({
  x: HANGAR_SPOTS[fighter].x + (seat === 'pilot' ? -3.2 : 3.2), y: 0, z: HANGAR_SPOTS[fighter].z - 9
})
/** Where a crew member runs to in the scramble (shared/scramble.ts): beside their fighter's tail, the pilot on its
 *  left and the copilot on its right, ready to climb in. */
export const boardSpot = (fighter: number, seat: 'pilot' | 'copilot') => ({
  x: HANGAR_SPOTS[fighter].x + (seat === 'pilot' ? -1.4 : 1.4), y: 0.1, z: HANGAR_SPOTS[fighter].z - 3.6
})
/** Where you stand when you're back from a mission (playtest: "can they be standing in front of their pilot pads
 *  instead of all in the same spot"): 2.5 m in front of your own pad, off it (standing on it would board you again),
 *  facing your fighter. */
export const returnSpot = (fighter: number, seat: 'pilot' | 'copilot') => {
  const p = padSpot(fighter, seat)
  return { x: p.x, y: 0.1, z: p.z - 2.5 }
}
/** The lead's place in the formation, out over the dark, facing the star (yaw 0, +z). */
export const LEAD: Vec3 = { x: MID, y: ARENA.center.y - 10, z: 72 }

// a five-ship V: the lead, then two pairs stepping back and out
const SLOT: Vec3[] = [
  { x: 0, y: 0, z: 0 },
  { x: -14, y: 0, z: -11 },
  { x: 14, y: 0, z: -11 },
  { x: -28, y: 1, z: -22 },
  { x: 28, y: 1, z: -22 }
]

export function formationSlot(id: number, lead: Vec3, yaw: number): Vec3 {
  const s = SLOT[id]
  const c = Math.cos((yaw * Math.PI) / 180)
  const n = Math.sin((yaw * Math.PI) / 180)
  return { x: lead.x + s.x * c + s.z * n, y: lead.y + s.y, z: lead.z - s.x * n + s.z * c }
}

function bez(p: Vec3[], u: number): Vec3 {
  const a = (1 - u) ** 3, b = 3 * (1 - u) ** 2 * u, c = 3 * (1 - u) * u * u, d = u ** 3
  return add(add(scale(p[0], a), scale(p[1], b)), add(scale(p[2], c), scale(p[3], d)))
}
function bezTangent(p: Vec3[], u: number): Vec3 {
  const d = (i: number) => ({ x: p[i + 1].x - p[i].x, y: p[i + 1].y - p[i].y, z: p[i + 1].z - p[i].z })
  return add(add(scale(d(0), 3 * (1 - u) ** 2), scale(d(1), 6 * (1 - u) * u)), scale(d(2), 3 * u * u))
}

/** Fighter `id`'s place and heading `t` seconds into the launch (0…LAUNCH_S). */
export function launchPath(id: number, t: number): Vec3 & { yaw: number; pitch: number } {
  const u = Math.max(0, Math.min(1, t / LAUNCH_S))
  const s = HANGAR_SPOTS[id]
  const slot = formationSlot(id, LEAD, 0)
  const ctrl = [s, add(s, { x: 0, y: 0, z: 90 }), add(slot, { x: 0, y: 0, z: -50 }), slot]
  const p = bez(ctrl, u)
  const d = bezTangent(ctrl, u)
  return { ...p, yaw: (Math.atan2(d.x, d.z) * 180) / Math.PI, pitch: (Math.atan2(d.y, Math.hypot(d.x, d.z)) * 180) / Math.PI }
}
