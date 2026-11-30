// The phone diorama (playtest screenshots from the phone app, v1.16.2: a daytime sky, white fog over everything past a
// short range, and no Heliovora from the deck; that app ignores a scene's Skybox, EnvironmentFog and fixedTime). Fog
// goes by distance from the camera, so while the game holds the camera the World is drawn shrunk by PHONE_K round the
// camera's own position: from there every object covers the same part of the view (twice as close, half the size),
// but the World's far corner is under 50 m away, inside the clear range, and its starfield walls show.
import { Vec3 } from './vec'

/** 1 / 33: the far corner (1,485 m) at 45 m; the chase camera's own ship (11 m back) at 0.33 m, past the 0.1 m near clip. */
export const PHONE_K = 0.03

/** Where a point of the World is drawn, shrunk by k round the camera at c. */
export const toView = (p: Vec3, c: Vec3, k: number): Vec3 => ({ x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k, z: c.z + (p.z - c.z) * k })

/** The transform of a root holding the World that draws it so: c (1 - k), scaled k. Off (no camera): the identity. */
export function dioramaRoot(c: Vec3 | null, k: number): { position: Vec3; scale: number } {
  if (!c) return { position: { x: 0, y: 0, z: 0 }, scale: 1 }
  return { position: { x: c.x * (1 - k), y: c.y * (1 - k), z: c.z * (1 - k) }, scale: k }
}
