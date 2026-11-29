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

/** A flat piece of the starfield over a rectangle of the ground. */
export const skyFloor = (r: Rect, y: number, tileM: number): SkyPlane => ({
  pos: { x: (r.x0 + r.x1) / 2, y, z: (r.z0 + r.z1) / 2 }, rot: { x: 90, y: 0, z: 0 },
  scale: { x: r.x1 - r.x0, y: r.z1 - r.z0, z: 1 }, repeat: { u: (r.x1 - r.x0) / tileM, v: (r.z1 - r.z0) / tileM }
})

/** The floor around a hole (the carrier's deck stands on the ground, and the starfield must not cover it): the strips
 *  south and north of it the full width, west and east of it its depth. */
export function floorAround(side: number, hole: Rect, y: number, tileM: number): SkyPlane[] {
  return [
    { x0: 0, x1: side, z0: 0, z1: hole.z0 },
    { x0: 0, x1: side, z0: hole.z1, z1: side },
    { x0: 0, x1: hole.x0, z0: hole.z0, z1: hole.z1 },
    { x0: hole.x1, x1: side, z0: hole.z0, z1: hole.z1 }
  ].filter((r) => r.x1 > r.x0 && r.z1 > r.z0).map((r) => skyFloor(r, y, tileM))
}

/** A default plane is 1 x 1 in its XY, facing Z; rot in degrees. With a hole, the floor leaves it open. */
export function phoneSkyPlanes(side: number, height: number, tileM: number, hole?: Rect): SkyPlane[] {
  const h = side / 2
  const flat = (y: number): SkyPlane => skyFloor({ x0: 0, x1: side, z0: 0, z1: side }, y, tileM)
  const wall = (pos: Vec3, yaw: number): SkyPlane => ({ pos, rot: { x: 0, y: yaw, z: 0 }, scale: { x: side, y: height, z: 1 }, repeat: { u: side / tileM, v: height / tileM } })
  return [
    ...(hole ? floorAround(side, hole, SKY_INSET, tileM) : [flat(SKY_INSET)]),
    flat(height - SKY_INSET),
    wall({ x: h, y: height / 2, z: SKY_INSET }, 0),
    wall({ x: h, y: height / 2, z: side - SKY_INSET }, 180),
    wall({ x: SKY_INSET, y: height / 2, z: h }, 90),
    wall({ x: side - SKY_INSET, y: height / 2, z: h }, -90)
  ]
}
