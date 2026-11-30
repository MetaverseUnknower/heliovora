// The phone diorama (shared/diorama.ts): on a phone every top-level entity of the World hangs from one root, which
// placeCamera (rig.ts) shrinks round the camera while the game holds it and resets when it hands the camera back.
// Left out: the engine's own entities, the camera and its target, and anything tied to the avatar (which is drawn
// where it really is). Particles don't scale with their parents, so on a phone their size, speed and emitter shape are
// scaled once, as they appear.
import {
  AvatarAttach, AvatarModifierArea, CameraModeArea, engine, Entity, ParticleSystem, Transform, VirtualCamera
} from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { dioramaRoot, PHONE_K } from '../shared/diorama'
import { Vec3 } from '../shared/vec'
import { hudState } from './hudState'

let root: Entity | undefined
const kept = new Set<Entity>()
const scaled = new Set<Entity>()
let at: Vec3 | null = null

/** Entities that must stay in the real World (the camera rig registers its own here). */
export const keepReal = (e: Entity) => kept.add(e)

/** Whether the World is drawn shrunk right now (the game holds the camera, on a phone). */
export const dioramaOn = () => !!root && at !== null

/** Called with the camera's position each time the game places it, and null when it hands the camera back. */
export function dioramaAt(c: Vec3 | null) {
  at = c
  if (!root) return
  const r = dioramaRoot(c, PHONE_K)
  const t = Transform.getMutable(root)
  t.position = Vector3.create(r.position.x, r.position.y, r.position.z)
  t.scale = Vector3.create(r.scale, r.scale, r.scale)
}

const real = (e: Entity) =>
  (e as number) < 512 || kept.has(e) || AvatarAttach.has(e) || AvatarModifierArea.has(e) || CameraModeArea.has(e) || VirtualCamera.has(e)

export function setupDiorama() {
  engine.addSystem(() => {
    if (!hudState.phone) return
    if (!root) {
      root = engine.addEntity()
      Transform.create(root, {})
      kept.add(root)
      dioramaAt(at)
    }
    for (const [e, t] of engine.getEntitiesWith(Transform)) {
      if (t.parent === undefined && !real(e)) Transform.getMutable(e).parent = root
    }
    for (const [e] of engine.getEntitiesWith(ParticleSystem)) {
      if (scaled.has(e)) continue
      scaled.add(e)
      const p = ParticleSystem.getMutable(e)
      if (p.initialSize) p.initialSize = { start: (p.initialSize.start ?? 1) * PHONE_K, end: (p.initialSize.end ?? 1) * PHONE_K }
      if (p.initialVelocitySpeed) p.initialVelocitySpeed = { start: (p.initialVelocitySpeed.start ?? 1) * PHONE_K, end: (p.initialVelocitySpeed.end ?? 1) * PHONE_K }
      if (p.gravity) p.gravity *= PHONE_K
      const s = p.shape
      if (s?.$case === 'sphere' && s.sphere.radius !== undefined) s.sphere.radius *= PHONE_K
      if (s?.$case === 'cone' && s.cone.radius !== undefined) s.cone.radius *= PHONE_K
    }
  })
}
