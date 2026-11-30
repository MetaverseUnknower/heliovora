// The phone's starfield (shared/phoneSky.ts): built once the explorer says it's a phone. Two models baked from its
// faces by tools/phone_sky_glb.cjs, unlit so the phone's fog doesn't swallow them (playtest on mobile: only the floor
// showed, "a fog all around"): the box, with the floor open over the deck and museum, and the patch that covers that
// opening while the carrier is away.
import { engine, Entity, GltfContainer, Transform } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { hudState } from './hudState'
import { carrierMode } from './carrier'

let patch: Entity | undefined
let patchShown = true

export function setupPhoneSky() {
  let built = false
  engine.addSystem(() => {
    if (built || !hudState.phone) return
    built = true
    const box = engine.addEntity()
    Transform.create(box, {})
    GltfContainer.create(box, { src: 'assets/models/phone_sky.glb' })
    patch = engine.addEntity()
    Transform.create(patch, {})
    GltfContainer.create(patch, { src: 'assets/models/phone_sky_patch.glb' })
  })
  engine.addSystem(() => {
    if (patch === undefined) return
    const away = carrierMode() !== 'home'
    if (away === patchShown) return
    patchShown = away
    Transform.getMutable(patch).scale = away ? Vector3.One() : Vector3.Zero()
  })
}
