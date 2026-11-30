// The phone's starfield (shared/phoneSky.ts): built once the explorer says it's a phone. Its planes take the phone's
// fog like everything else, so in flight they show because the World is drawn shrunk round the camera
// (client/diorama.ts); aboard, a backdrop across the bay stands in for them.
import { engine, Entity, Material, MeshRenderer, TextureWrapMode, Transform } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { ARENA } from '../shared/arena'
import { BAY_BACKDROP, PHONE_SKY_TOP, phoneSkyPlanes, Rect, skyFloor, SKY_INSET, SkyPlane } from '../shared/phoneSky'
import { dioramaOn } from './diorama'
import { HANGAR } from '../shared/formation'
import { MUSEUM } from '../shared/museum'
import { carrierMode } from './carrier'
import { hudState } from './hudState'

const TILE_M = 160
/** The deck and the museum stand on the ground (tools/blender/hangar.py's deck box, museum.py's room): left open. */
const DECK: Rect = { x0: HANGAR.x0 - 6, x1: MUSEUM.x1, z0: HANGAR.z0 - 2, z1: HANGAR.z1 + 4 }

let patches: { e: Entity; scale: Vector3 }[] = []
let patchShown = true
let backdrop: Entity | undefined
let backdropShown = true

export function setupPhoneSky() {
  let built = false
  engine.addSystem(() => {
    if (built || !hudState.phone) return
    built = true
    const texture = Material.Texture.Common({ src: 'assets/images/phone_sky.jpg', wrapMode: TextureWrapMode.TWM_REPEAT })
    const add = (p: SkyPlane) => {
      const e = engine.addEntity()
      Transform.create(e, { position: Vector3.create(p.pos.x, p.pos.y, p.pos.z), rotation: Quaternion.fromEulerDegrees(p.rot.x, p.rot.y, p.rot.z), scale: Vector3.create(p.scale.x, p.scale.y, p.scale.z) })
      const { u, v } = p.repeat
      MeshRenderer.setPlane(e, [0, 0, u, 0, u, v, 0, v, 0, 0, u, 0, u, v, 0, v])
      Material.setBasicMaterial(e, { texture })
      return e
    }
    phoneSkyPlanes(ARENA.sceneMax, PHONE_SKY_TOP, TILE_M, DECK).forEach(add)
    // while the carrier is away (it leaves once you're out), the deck's ground is covered too
    patches = skyFloor(DECK, SKY_INSET, TILE_M).map((p) => ({ e: add(p), scale: Vector3.create(p.scale.x, p.scale.y, 1) }))
    backdrop = add(BAY_BACKDROP)
  })
  // the bay's backdrop only while you're aboard: in flight the World is shrunk out of the fog and the real sky shows
  engine.addSystem(() => {
    if (backdrop === undefined) return
    const on = !dioramaOn()
    if (on === backdropShown) return
    backdropShown = on
    Transform.getMutable(backdrop).scale = on ? Vector3.create(BAY_BACKDROP.scale.x, BAY_BACKDROP.scale.y, 1) : Vector3.Zero()
  })
  engine.addSystem(() => {
    if (!patches.length) return
    const away = carrierMode() !== 'home'
    if (away === patchShown) return
    patchShown = away
    for (const p of patches) Transform.getMutable(p.e).scale = away ? p.scale : Vector3.Zero()
  })
}
