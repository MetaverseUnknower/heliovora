// The phone's sky (playtest on mobile: "the ground still shows, our custom skybox is not visible at all, and it seems
// like it's daytime"): the phone's explorer draws its own sky and ground instead of our Skybox, and a scene's meshes
// are hidden outside its parcels and above its height, so no sky sphere could reach past them. Instead the inside of
// the World's box is lined with a repeating starfield (tools/phone_sky.py): a floor over the ground, a ceiling and
// four walls, just inside the bounds. Phones only: on desktop our Skybox is sharper.
import { Vec3 } from './vec'

/** How far inside the bounds; the floor at 2 cm, above the ground but under anything standing on it. */
export const SKY_INSET = 0.02

export type SkyPlane = { pos: Vec3; rot: Vec3; scale: Vec3; repeat: { u: number; v: number } }

export type Rect = { x0: number; x1: number; z0: number; z1: number }

/** No piece wider or taller than this (an older phone explorer hides a mesh that crosses the scene's bounds whole, so
 *  smaller pieces keep the rest showing). */
export const PIECE_M = 256
/** The top of the phone's sky box: the World's ceiling (shared/arena.ts WORLD_HEIGHT), less the inset. */
export const PHONE_SKY_TOP = 330

/** The deck's backdrop on a phone: a starfield across the bay, 10 m out and wider and taller than its opening seen
 *  from the deck (the bay is x 482..542, 12 m high, at z 48; from the spawn at z 10 it spans 38 m of depth), so the
 *  phone's fogged daytime sky doesn't show through it. Only while the World is at its true size. */
export const BAY_BACKDROP: SkyPlane = { pos: { x: 512, y: 20, z: 58 }, rot: { x: 0, y: 0, z: 0 }, scale: { x: 110, y: 40, z: 1 }, repeat: { u: 110 / 160, v: 40 / 160 } }

const cuts = (a: number, b: number) => {
  const n = Math.max(1, Math.ceil((b - a) / PIECE_M - 1e-9))
  return Array.from({ length: n }, (_, i) => [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n])
}

/** A flat piece of the starfield over a rectangle of the ground (or the ceiling), cut into pieces. */
export const skyFloor = (r: Rect, y: number, tileM: number): SkyPlane[] =>
  cuts(r.x0, r.x1).flatMap(([x0, x1]) =>
    cuts(r.z0, r.z1).map(([z0, z1]) => ({
      pos: { x: (x0 + x1) / 2, y, z: (z0 + z1) / 2 }, rot: { x: 90, y: 0, z: 0 },
      scale: { x: x1 - x0, y: z1 - z0, z: 1 }, repeat: { u: (x1 - x0) / tileM, v: (z1 - z0) / tileM }
    }))
  )

/** The floor around a hole (the carrier's deck stands on the ground, and the starfield must not cover it): the strips
 *  south and north of it the full width, west and east of it its depth. */
export function floorAround(side: number, hole: Rect, y: number, tileM: number): SkyPlane[] {
  return [
    { x0: 0, x1: side, z0: 0, z1: hole.z0 },
    { x0: 0, x1: side, z0: hole.z1, z1: side },
    { x0: 0, x1: hole.x0, z0: hole.z0, z1: hole.z1 },
    { x0: hole.x1, x1: side, z0: hole.z0, z1: hole.z1 }
  ].filter((r) => r.x1 > r.x0 && r.z1 > r.z0).flatMap((r) => skyFloor(r, y, tileM))
}

/** A wall along x (at z) or along z (at x), from the floor to top, cut into pieces. */
function wall(side: number, top: number, tileM: number, along: 'x' | 'z', at: number, yaw: number): SkyPlane[] {
  return cuts(0, side).flatMap(([a0, a1]) =>
    cuts(0, top).map(([y0, y1]) => ({
      pos: along === 'x' ? { x: (a0 + a1) / 2, y: (y0 + y1) / 2, z: at } : { x: at, y: (y0 + y1) / 2, z: (a0 + a1) / 2 },
      rot: { x: 0, y: yaw, z: 0 }, scale: { x: a1 - a0, y: y1 - y0, z: 1 }, repeat: { u: (a1 - a0) / tileM, v: (y1 - y0) / tileM }
    }))
  )
}

/** A default plane is 1 x 1 in its XY, facing Z; rot in degrees. With a hole, the floor leaves it open. The box runs
 *  from the ground to top. */
export function phoneSkyPlanes(side: number, top: number, tileM: number, hole?: Rect): SkyPlane[] {
  const all: Rect = { x0: 0, x1: side, z0: 0, z1: side }
  return [
    ...(hole ? floorAround(side, hole, SKY_INSET, tileM) : skyFloor(all, SKY_INSET, tileM)),
    ...skyFloor(all, top - SKY_INSET, tileM),
    ...wall(side, top, tileM, 'x', SKY_INSET, 0),
    ...wall(side, top, tileM, 'x', side - SKY_INSET, 180),
    ...wall(side, top, tileM, 'z', SKY_INSET, 90),
    ...wall(side, top, tileM, 'z', side - SKY_INSET, -90)
  ]
}

