// A planet's atmosphere as seen from space (LIV-243): a thin glowing limb of air round its outline. A disc that always
// faces you, its texture (assets/images/atmosphere_halo.png) clear over the planet, brightest at its edge (1/1.18 of
// the disc's radius), fading fast outward; sized each frame to the outline as the camera sees it (perspective). Used
// by the training planet (practice.ts) and the garden world beyond the arena (arena.ts).
import { Billboard, BillboardMode, engine, Entity, Material, MaterialTransparencyMode, MeshRenderer, Transform } from '@dcl/sdk/ecs'
import { Color3, Vector3 } from '@dcl/sdk/math'
import { silhouetteRadius } from '../shared/practiceSky'
import { dist, Vec3 } from '../shared/vec'

export function makeHalo(color: Color3, intensity: number): Entity {
  const e = engine.addEntity()
  Transform.create(e, { scale: Vector3.Zero() })
  MeshRenderer.setPlane(e)
  haloLook(e, color, intensity)
  Billboard.create(e, { billboardMode: BillboardMode.BM_ALL })
  return e
}

export function haloLook(e: Entity, color: Color3, intensity: number) {
  const tex = Material.Texture.Common({ src: 'assets/images/atmosphere_halo.png' })
  Material.setPbrMaterial(e, {
    texture: tex, emissiveTexture: tex, emissiveColor: color, emissiveIntensity: intensity,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND, castShadows: false
  })
}

/** Round a planet at c of radius r, from wherever the camera is; `strength` 0..1 shrinks it away (0 hides it). */
export function placeHalo(e: Entity, c: Vec3, r: number, strength = 1) {
  const camAt = Transform.getOrNull(engine.CameraEntity)?.position
  const t = Transform.getMutable(e)
  const d = camAt ? dist(camAt, c) : Infinity
  if (!camAt || strength <= 0.01 || d <= r * 1.001) {
    t.scale = Vector3.Zero()
    return
  }
  const sz = 2 * 1.18 * Math.min(silhouetteRadius(r, d), r * 6) * (0.85 + 0.15 * strength)
  t.position = Vector3.create(c.x, c.y, c.z)
  t.scale = Vector3.create(sz, sz, sz)
}
