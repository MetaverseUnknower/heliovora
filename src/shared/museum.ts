// The Xenobotany Archive's layout (pure; the room is tools/blender/museum.py, the client src/client/museum.ts): a museum
// of the Heliovora through the hangar's east doorway (playtest: "add another room to the carrier ship ... a museum with
// a map of the Heliovora outbreak ... hear the documentary and look at all sorts of different exhibits"). The 40 slides
// hang so every wall reads left to right and walking them reads the chapters in order (playtest frames: run in walking
// order, some walls read backwards): from the doorway along the first exhibit wall (1), back along the south wall
// (2-3), out along the second exhibit wall's south face (4), back along the first's north face (5), out along the north
// wall (6-7), back along the second's north face (8) to the documentary screen. The outbreak map fills the east wall.
import { ARENA } from './arena'
import { MUSEUM_SLIDES } from './museumSlides'
import { SHOWCASE_SPECIES } from './speciesShowcase'
import { Vec3 } from './vec'

/** The models were authored round a middle of 512 (a 64-parcel scene); SHIFT moves them to this scene's middle. */
export const SHIFT = ARENA.sceneMax / 2 - 512
const X = (x: number) => x + SHIFT
/** The room (museum.py): x0 is the hangar's hull, the passage through it at z 14-20. */
export const MUSEUM = { x0: X(552), x1: X(598), z0: 6, z1: 46, top: 9, door: { x0: X(546), z0: 14, z1: 20 }, walls: [19, 33], wx0: X(560), wx1: X(584) }
/** The documentary screen on the west wall, and the outbreak map on the east. */
export const SCREEN = { x: MUSEUM.x0 + 0.06, y: 4.2, z: 35, w: 12, h: 6.75 }
export const MAP = { x: MUSEUM.x1 - 0.06, y: 4.4, z: 26, w: 34, h: 7.65 }

export function inMuseum(p: Vec3): boolean {
  if (p.y < -1 || p.y > MUSEUM.top) return false
  const room = p.x > MUSEUM.x0 && p.x < MUSEUM.x1 && p.z > MUSEUM.z0 && p.z < MUSEUM.z1
  const passage = p.x > MUSEUM.door.x0 - 1 && p.x <= MUSEUM.x0 + 0.5 && p.z > MUSEUM.door.z0 && p.z < MUSEUM.door.z1
  return room || passage
}

/** Where a slide hangs: its centre, its size, and which way it faces (yaw: 0 faces -z). */
export type Place = { slide: number; x: number; y: number; z: number; w: number; h: number; yaw: number }

export function slidePlaces(): Place[] {
  const out: Place[] = []
  const run = (first: number, n: number, x0: number, step: number, z: number, y: number, w: number, yaw: number) => {
    for (let i = 0; i < n; i++) out.push({ slide: first + i, x: x0 + i * step, y, z, w, h: (w * 9) / 16, yaw })
  }
  const [a, b] = MUSEUM.walls
  // yaw 0 faces -z (you look +z, reading west to east); yaw 180 faces +z (you look -z, reading east to west)
  run(0, 5, X(562.5), 4.6, a - 0.22, 2.6, 3.8, 0) // first exhibit wall's south face: chapter 1
  run(5, 10, X(593.35), -4.15, MUSEUM.z0 + 0.06, 3.2, 3.8, 180) // south wall: chapters 2-3
  run(15, 5, X(562.5), 4.6, b - 0.22, 2.6, 3.8, 0) // second exhibit wall's south face: 4
  run(20, 5, X(580.9), -4.6, a + 0.22, 2.6, 3.8, 180) // first exhibit wall's north face: 5
  run(25, 10, X(556), 4.15, MUSEUM.z1 - 0.06, 3.2, 3.8, 0) // north wall: 6-7
  run(35, 5, X(580.9), -4.6, b + 0.22, 2.6, 3.8, 180) // second exhibit wall's north face: 8
  return out.filter((p) => p.slide < MUSEUM_SLIDES.length)
}

// ---- the Species Showcase: the same hall mirrored to the hangar's west (playtest: "another xenobotany archive at the
// other end of the hangar ... a showcase of random discovered species in the Galaxy Gardeners game, with a link to that
// game"): the species players discovered there (speciesShowcase.ts), on the same walls, the game's banner and link on
// the far wall where the outbreak map is in the other
const mirror = (x: number) => ARENA.sceneMax - x
export const SHOWCASE = { x0: mirror(MUSEUM.x1), x1: mirror(MUSEUM.x0), z0: MUSEUM.z0, z1: MUSEUM.z1 }
/** The far (west) wall's banner and link, and the intro by the doorway. */
export const SHOWCASE_BANNER = { x: SHOWCASE.x0 + 0.06, y: 4.4, z: 26 }

export function inShowcase(p: Vec3): boolean {
  return inMuseum({ x: mirror(p.x), y: p.y, z: p.z })
}

/** Where each species hangs: the museum's slide places, mirrored, squared (the scans are square). */
export function speciesPlaces(): Place[] {
  return slidePlaces()
    .filter((p) => p.slide < SHOWCASE_SPECIES.length)
    .map((p) => ({ ...p, x: mirror(p.x), w: 2.7, h: 2.7, y: p.y + 0.2 }))
}
