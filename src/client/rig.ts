// The flying rig: the avatar parked out of sight with its controls off, a fighter model with a headlight, and a
// virtual camera that the pilot or copilot code moves each frame.
import {
  CameraModeArea, CameraType, engine, Entity, GltfContainer, InputModifier, LightSource, MainCamera, Material,
  MeshCollider, MeshRenderer, Transform, VirtualCamera
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { movePlayerTo } from '~system/RestrictedActions'
import { Vec3 } from '../shared/vec'

/** Where avatars wait while they fly: a closed box in the scene's south-west corner, below the arena floor. */
export const PARK = { x: 6, y: 0.5, z: 6 }
const V = (p: Vec3) => Vector3.create(p.x, p.y, p.z)

let boxBuilt = false
export function parkAvatar() {
  if (!boxBuilt) {
    boxBuilt = true
    const dark = Color4.create(0.01, 0.01, 0.02, 1)
    const wall = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
      const e = engine.addEntity()
      Transform.create(e, { position: Vector3.create(PARK.x + x, y, PARK.z + z), scale: Vector3.create(sx, sy, sz) })
      MeshRenderer.setBox(e)
      MeshCollider.setBox(e)
      Material.setPbrMaterial(e, { albedoColor: dark })
    }
    wall(0, -0.1, 0, 4.4, 0.2, 4.4)
    wall(0, 3.1, 0, 4.4, 0.2, 4.4)
    wall(2.1, 1.5, 0, 0.2, 3, 4)
    wall(-2.1, 1.5, 0, 0.2, 3, 4)
    wall(0, 1.5, 2.1, 4, 3, 0.2)
    wall(0, 1.5, -2.1, 4, 3, 0.2)
    const area = engine.addEntity()
    Transform.create(area, { position: Vector3.create(PARK.x, 1.5, PARK.z) })
    CameraModeArea.create(area, { area: Vector3.create(4, 3, 4), mode: CameraType.CT_FIRST_PERSON })
  }
  movePlayerTo({ newRelativePosition: V(PARK) }).catch(() => {})
  InputModifier.createOrReplace(engine.PlayerEntity, { mode: InputModifier.Mode.Standard({ disableAll: true }) })
}

export function unparkAvatar(to: Vec3, look: Vec3) {
  InputModifier.deleteFrom(engine.PlayerEntity)
  movePlayerTo({ newRelativePosition: V(to), cameraTarget: V(look) }).catch(() => {})
}

// ---- the camera
const cam = engine.addEntity()
const look = engine.addEntity()
let camMade = false
export function useCamera(on: boolean) {
  if (!camMade) {
    camMade = true
    Transform.create(cam, {})
    Transform.create(look, {})
    // aimed by hand each frame: lookAtEntity didn't turn the camera in the explorer (playtest, Nov 28)
    // a cut, not a glide: gliding from the avatar's view into the first shot passed through the hangar wall
    VirtualCamera.create(cam, { defaultTransition: { transitionMode: VirtualCamera.Transition.Time(0) } })
  }
  if (on) MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: cam })
  else MainCamera.deleteFrom(engine.CameraEntity)
}
/** Put the camera at `pos` looking at `at`; `up` rolls it (the pilot's chase camera rolls with the ship). */
export function placeCamera(pos: Vec3, at: Vec3, up?: Vec3) {
  const t = Transform.getMutable(cam)
  t.position = V(pos)
  const d = Vector3.subtract(V(at), V(pos))
  if (Vector3.length(d) > 1e-3) t.rotation = Quaternion.lookRotation(d, up ? V(up) : Vector3.Up())
  Transform.getMutable(look).position = V(at)
}

// ---- fighters
/** Yaw 0 faces +z; pitch up is positive; bank positive dips the right wing. */
export const fighterRotation = (yaw: number, pitch: number, bank: number) => Quaternion.fromEulerDegrees(-pitch, yaw, -bank)

export type FighterModel = { root: Entity; headlight: Entity; turret: Entity; glow: Entity }
/** The fighter is ~8.3 m long, nose +z (tools/blender/fighter.py); its turret sits behind the canopy. */
export const TURRET_AT = { x: 0, y: 0.7, z: -1.2 } // on the hull's top (fighter.py TURRET_AT)
export function makeFighter(tint: Color3): FighterModel {
  const root = engine.addEntity()
  Transform.create(root, { scale: Vector3.Zero() })
  const hull = engine.addEntity()
  Transform.create(hull, { parent: root })
  GltfContainer.create(hull, { src: 'assets/models/fighter.glb' })
  const turret = engine.addEntity()
  Transform.create(turret, { parent: root, position: V(TURRET_AT) })
  GltfContainer.create(turret, { src: 'assets/models/fighter_turret.glb' })
  const headlight = engine.addEntity()
  Transform.create(headlight, { parent: root, position: Vector3.create(0, 0, 4.5) })
  LightSource.create(headlight, { type: LightSource.Type.Spot({ innerAngle: 18, outerAngle: 34 }), color: Color3.create(0.85, 0.95, 1), intensity: 900000, range: 140, active: false })
  // a faint glow so you can always see your own ship against the black
  const glow = engine.addEntity()
  Transform.create(glow, { parent: root, position: Vector3.create(0, 3, -3) })
  LightSource.create(glow, { type: LightSource.Type.Point({}), color: Color3.create(0.7, 0.85, 1), intensity: 6000, range: 12, active: false })
  // running lights on the radiator fins' front tips, in the fighter's own colour, so wingmates are seen in the dark
  for (const x of [-1.75, 1.75]) {
    const e = engine.addEntity()
    Transform.create(e, { parent: root, position: Vector3.create(x, 1.5, -0.15), scale: Vector3.create(0.3, 0.3, 0.3) })
    MeshRenderer.setSphere(e)
    Material.setPbrMaterial(e, { albedoColor: Color4.create(tint.r, tint.g, tint.b, 1), emissiveColor: tint, emissiveIntensity: 8 })
  }
  return { root, headlight, turret, glow }
}
export function placeFighter(m: FighterModel, p: { x: number; y: number; z: number; yaw: number; pitch: number; bank: number } | null, lights = true) {
  const t = Transform.getMutable(m.root)
  if (!p) {
    t.scale = Vector3.Zero()
    LightSource.getMutable(m.headlight).active = false
    LightSource.getMutable(m.glow).active = false
    return
  }
  t.position = Vector3.create(p.x, p.y, p.z)
  t.rotation = fighterRotation(p.yaw, p.pitch, p.bank)
  t.scale = Vector3.One()
  LightSource.getMutable(m.headlight).active = lights
  LightSource.getMutable(m.glow).active = lights
}
export const TINTS = [Color3.create(0.2, 1, 0.9), Color3.create(1, 0.6, 0.2), Color3.create(0.5, 1, 0.3), Color3.create(1, 0.35, 0.7)]
