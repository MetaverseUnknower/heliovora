// The flying rig: the avatar parked out of sight with its controls off, a fighter model with a headlight, and a
// virtual camera that the pilot or copilot code moves each frame.
import { CAMERA_FOV } from '../shared/videoFit'
import {
  CameraModeArea, CameraType, engine, Entity, GltfContainer, InputModifier, LightSource, MainCamera, Material,
  MeshCollider, MeshRenderer, ParticleSystem, PBParticleSystem_BlendMode, PBParticleSystem_SimulationSpace, Transform, VirtualCamera
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { movePlayerTo } from '~system/RestrictedActions'
import { JetLevels } from '../shared/jets'
import { Vec3 } from '../shared/vec'
import { CamLock, camLockStep } from '../shared/camLock'

/** Where avatars wait while they fly: a closed box in the scene's south-west corner, below the arena floor. */
export const PARK = { x: 6, y: 0.5, z: 6 }
const V = (p: Vec3) => Vector3.create(p.x, p.y, p.z)

let boxBuilt = false
// the box's first-person rule exists only while you're parked in it: entering a CameraModeArea locks the explorer's
// camera input, and when the exit wasn't seen (you're teleported out) the lock stayed, so even its photo camera (C)
// couldn't be closed (playtest: "there is really no way to close out of the Camera once I hit C?"; unity-explorer
// EmitInWorldCameraInputSystem returns while !CameraInputChangeEnabled). Removing the component always releases it.
const parkArea = engine.addEntity()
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
    Transform.create(parkArea, { position: Vector3.create(PARK.x, 1.5, PARK.z) })
  }
  CameraModeArea.createOrReplace(parkArea, { area: Vector3.create(4, 3, 4), mode: CameraType.CT_FIRST_PERSON })
  movePlayerTo({ newRelativePosition: V(PARK) }).catch(() => {})
  InputModifier.createOrReplace(engine.PlayerEntity, { mode: InputModifier.Mode.Standard({ disableAll: true }) })
}

export function unparkAvatar(to: Vec3, look: Vec3) {
  InputModifier.deleteFrom(engine.PlayerEntity)
  CameraModeArea.deleteFrom(parkArea)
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
    // its field of view set (the explorer's default): left unset it kept whatever its own camera had, and the briefing's
    // panel is sized for it (shared/videoFit.ts)
    VirtualCamera.create(cam, { defaultTransition: { transitionMode: VirtualCamera.Transition.Time(0) }, fov: CAMERA_FOV })
  }
  wantCam = on
  stepCam()
}

// C's lock (shared/camLock.ts): a CameraModeArea round the avatar from just before the scene takes the camera until it
// hands it back, so the explorer's photo camera can't be opened (or is closed) while the game holds the view (playtest:
// stuck in the C camera)
const camLock = engine.addEntity()
let lock: CamLock = { lockSince: 0 }
let wantCam = false
let lockSystem = false
function stepCam() {
  if (!lockSystem) {
    lockSystem = true
    engine.addSystem(stepCam)
  }
  const r = camLockStep(lock, wantCam, Date.now())
  lock = r.state
  const at = Transform.getOrNull(engine.PlayerEntity)?.position
  if (r.area) {
    if (!Transform.has(camLock)) Transform.create(camLock, {})
    if (at) Transform.getMutable(camLock).position = Vector3.create(at.x, at.y + 1, at.z)
    if (!CameraModeArea.has(camLock)) CameraModeArea.create(camLock, { area: Vector3.create(4, 4, 4), mode: CameraType.CT_THIRD_PERSON })
  } else if (CameraModeArea.has(camLock)) CameraModeArea.deleteFrom(camLock)
  const live = MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity === cam
  if (r.camera && !live) MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: cam })
  // hand the camera back by clearing it, never by deleting MainCamera: the explorer's removal path turns the scene
  // camera off but never lifts its "camera locked" restriction, so the player's camera stayed stuck (playtest: "my
  // camera got stuck after i won"; unity-explorer MainCameraSystem, HandleMainCameraRemoval vs HandleVirtualCameraChange)
  else if (!r.camera && live) MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: undefined })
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

export type FighterModel = { root: Entity; headlight: Entity; turret: Entity; glow: Entity; jets: Jet[] }
/** A thruster group: the jets.ts ones, plus the attitude jets that turn the ship (your own ship only). */
type JetGroup = keyof JetLevels | 'yawL' | 'yawR' | 'pitchU' | 'pitchD'
type Jet = { group: JetGroup; flame: Entity; len: number; width: number; on: number; emitter: Entity; rate: number }

// the visible thrusters: [group, nozzle (ship space: x right, y up, z forward), flame direction, full length, width]
const NOZZLES: [JetGroup, Vec3, Vec3, number, number][] = [
  ['main', { x: -1.75, y: 0, z: -4.15 }, { x: 0, y: 0, z: -1 }, 2.2, 0.41],
  ['main', { x: 1.75, y: 0, z: -4.15 }, { x: 0, y: 0, z: -1 }, 2.2, 0.41],
  ['main', { x: 0, y: 0, z: -3.8 }, { x: 0, y: 0, z: -1 }, 1.87, 0.47],
  ['main', { x: 4.3, y: 1.03, z: -3.08 }, { x: 0, y: 0, z: -1 }, 1.21, 0.17], // an X-wing's tip pod
  ['main', { x: 4.3, y: -1.03, z: -3.08 }, { x: 0, y: 0, z: -1 }, 1.21, 0.17], // an X-wing's tip pod
  ['main', { x: -4.3, y: 1.03, z: -3.08 }, { x: 0, y: 0, z: -1 }, 1.21, 0.17], // an X-wing's tip pod
  ['main', { x: -4.3, y: -1.03, z: -3.08 }, { x: 0, y: 0, z: -1 }, 1.21, 0.17], // an X-wing's tip pod
  ['retro', { x: -1.75, y: 0, z: 0.7 }, { x: 0, y: 0, z: 1 }, 1.1, 0.19],
  ['retro', { x: 1.75, y: 0, z: 0.7 }, { x: 0, y: 0, z: 1 }, 1.1, 0.19],
  ['port', { x: -2.4, y: 0, z: 0.4 }, { x: -1, y: 0, z: 0 }, 0.88, 0.17],
  ['port', { x: -2.4, y: 0, z: -3.5 }, { x: -1, y: 0, z: 0 }, 0.88, 0.17],
  ['starboard', { x: 2.4, y: 0, z: 0.4 }, { x: 1, y: 0, z: 0 }, 0.88, 0.17],
  ['starboard', { x: 2.4, y: 0, z: -3.5 }, { x: 1, y: 0, z: 0 }, 0.88, 0.17],
  ['belly', { x: -1.75, y: -0.6, z: -1.5 }, { x: 0, y: -1, z: 0 }, 0.88, 0.19],
  ['belly', { x: 1.75, y: -0.6, z: -1.5 }, { x: 0, y: -1, z: 0 }, 0.88, 0.19],
  ['belly', { x: 0, y: -1.05, z: 0.2 }, { x: 0, y: -1, z: 0 }, 0.88, 0.19],
  ['roof', { x: -1.75, y: 0.6, z: 0.5 }, { x: 0, y: 1, z: 0 }, 0.88, 0.17],
  ['roof', { x: 1.75, y: 0.6, z: 0.5 }, { x: 0, y: 1, z: 0 }, 0.88, 0.17],
  ['rollRight', { x: 2.4, y: 0.3, z: -1.5 }, { x: 0, y: 1, z: 0 }, 0.77, 0.15],
  ['rollRight', { x: -2.4, y: -0.3, z: -1.5 }, { x: 0, y: -1, z: 0 }, 0.77, 0.15],
  ['rollLeft', { x: -2.4, y: 0.3, z: -1.5 }, { x: 0, y: 1, z: 0 }, 0.77, 0.15],
  ['rollLeft', { x: 2.4, y: -0.3, z: -1.5 }, { x: 0, y: -1, z: 0 }, 0.77, 0.15],
  // attitude jets (the mouse turning the ship): a pair at the nose and tail push opposite ways
  ['yawR', { x: -2.4, y: 0, z: 0.4 }, { x: -1, y: 0, z: 0 }, 0.6, 0.1],
  ['yawR', { x: 2.4, y: 0, z: -3.5 }, { x: 1, y: 0, z: 0 }, 0.6, 0.1],
  ['yawL', { x: 2.4, y: 0, z: 0.4 }, { x: 1, y: 0, z: 0 }, 0.6, 0.1],
  ['yawL', { x: -2.4, y: 0, z: -3.5 }, { x: -1, y: 0, z: 0 }, 0.6, 0.1],
  ['pitchU', { x: 0, y: -0.35, z: 3.6 }, { x: 0, y: -1, z: 0 }, 0.6, 0.1],
  ['pitchU', { x: 0, y: 0.75, z: -3.2 }, { x: 0, y: 1, z: 0 }, 0.6, 0.1],
  ['pitchD', { x: 0, y: 0.45, z: 3.6 }, { x: 0, y: 1, z: 0 }, 0.6, 0.1],
  ['pitchD', { x: 0, y: -0.6, z: -3.2 }, { x: 0, y: -1, z: 0 }, 0.6, 0.1]
]

/** Fire the visible thrusters (jetLevels), and the attitude jets for `turn` (yaw right / pitch up positive, -1..1):
 *  each flame's length follows its level, eased so it flickers on and off, and its exhaust particles with it. */
export function setJets(m: FighterModel, levels: JetLevels, dt: number, turn = { yaw: 0, pitch: 0 }) {
  const t = Date.now() / 1000
  const att = (v: number) => (Math.abs(v) < 0.08 ? 0 : Math.min(1, Math.abs(v) * 1.5))
  const lv: Record<JetGroup, number> = {
    ...levels,
    yawR: turn.yaw > 0 ? att(turn.yaw) : 0, yawL: turn.yaw < 0 ? att(turn.yaw) : 0,
    pitchU: turn.pitch > 0 ? att(turn.pitch) : 0, pitchD: turn.pitch < 0 ? att(turn.pitch) : 0
  }
  for (const j of m.jets) {
    const want = lv[j.group]
    j.on += (want - j.on) * Math.min(1, dt * 18)
    const flick = 1 + 0.12 * Math.sin(t * 47 + j.len * 13)
    const l = j.on > 0.02 ? j.len * j.on * flick : 0
    const w = l > 0 ? j.width * (0.7 + 0.3 * Math.min(1, j.on)) : 0
    const tr = Transform.getMutable(j.flame)
    tr.scale = Vector3.create(w, l, w)
    tr.position = Vector3.create(0, l / 2, 0)
    // the exhaust: only touched when the jet's strength changes a step (on, off, boost)
    const main = j.group === 'main' || j.group === 'retro'
    const rate = want > 0.05 ? Math.round(((main ? 45 : 24) * Math.min(2.6, want)) / 6) * 6 : 0
    if (rate !== j.rate) {
      j.rate = rate
      const ps = ParticleSystem.getMutable(j.emitter)
      ps.active = rate > 0
      ps.rate = rate
    }
  }
}
/** The fighter is ~8.3 m long, nose +z (tools/blender/fighter.py); its turret sits behind the canopy. */
export const TURRET_AT = { x: 0, y: 0.7, z: -1.2 } // on the hull's top (fighter.py TURRET_AT)
/** Fighter `id`'s model: its own paint (fighter.py TINTS) and running lights in its colour. */
export function makeFighter(id: number): FighterModel {
  const tint = TINTS[id]
  const root = engine.addEntity()
  Transform.create(root, { scale: Vector3.Zero() })
  const hull = engine.addEntity()
  Transform.create(hull, { parent: root })
  GltfContainer.create(hull, { src: `assets/models/fighter_${id}.glb` })
  const turret = engine.addEntity()
  Transform.create(turret, { parent: root, position: V(TURRET_AT) })
  GltfContainer.create(turret, { src: 'assets/models/fighter_turret.glb' })
  const headlight = engine.addEntity()
  Transform.create(headlight, { parent: root, position: Vector3.create(0, 0, 4.5) })
  LightSource.create(headlight, { type: LightSource.Type.Spot({ innerAngle: 18, outerAngle: 34 }), color: Color3.create(0.85, 0.95, 1), intensity: 900000, range: 140, active: false })
  // a faint glow so you can always see your own ship against the black
  const glow = engine.addEntity()
  Transform.create(glow, { parent: root, position: Vector3.create(0, 3, -3) })
  LightSource.create(glow, { type: LightSource.Type.Point({}), color: Color3.create(0.7, 0.85, 1), intensity: 40000, range: 16, active: false }) // playtest: your own hull was all but invisible
  // running lights on the radiator fins' front tips, in the fighter's own colour, so wingmates are seen in the dark
  for (const x of [-1.75, 1.75]) {
    const e = engine.addEntity()
    Transform.create(e, { parent: root, position: Vector3.create(x, 1.5, -0.15), scale: Vector3.create(0.3, 0.3, 0.3) })
    MeshRenderer.setSphere(e)
    Material.setPbrMaterial(e, { albedoColor: Color4.create(tint.r, tint.g, tint.b, 1), emissiveColor: tint, emissiveIntensity: 8 })
  }
  const jets: Jet[] = NOZZLES.map(([group, at, dir, len, width]) => {
    const nozzle = engine.addEntity()
    Transform.create(nozzle, { parent: root, position: V(at), rotation: Quaternion.fromToRotation(Vector3.Up(), V(dir)) })
    const flame = engine.addEntity()
    Transform.create(flame, { parent: nozzle, scale: Vector3.Zero() })
    MeshRenderer.setCylinder(flame, 0.5, 0.05) // wide at the nozzle, a point at its tip
    // tinted and only moderately bright: at emission 9 the explorer blew them out to solid white spikes (playtest)
    const hot = group === 'main' ? Color3.create(0.2, 0.7, 1) : Color3.create(0.55, 0.8, 1)
    Material.setPbrMaterial(flame, { albedoColor: Color4.create(hot.r, hot.g, hot.b, 1), emissiveColor: hot, emissiveIntensity: group === 'main' ? 2.4 : 1.6, castShadows: false })
    // its exhaust particles: a short cone out of the nozzle that rides with the ship (left behind in world space, a ship
    // at 35-110 m/s trailed them back through the chase camera, where they loomed as big grey discs: playtest frames),
    // living only long enough to make a few metres of stream; additive, cyan for the engines, paler for the small jets
    const main = group === 'main' || group === 'retro'
    const emitter = engine.addEntity()
    Transform.create(emitter, { parent: root, position: V(at), rotation: Quaternion.fromToRotation(Vector3.Forward(), V(dir)) })
    ParticleSystem.create(emitter, {
      active: false,
      rate: 0,
      maxParticles: main ? 90 : 30,
      lifetime: main ? 0.22 : 0.15,
      gravity: 0,
      initialSize: main ? { start: 0.3, end: 0.5 } : { start: 0.1, end: 0.16 },
      sizeOverTime: { start: 1, end: 0.15 },
      initialColor: main
        ? { start: Color4.create(0.5, 0.95, 1, 0.9), end: Color4.create(0.3, 0.75, 1, 0.9) }
        : { start: Color4.create(0.6, 0.95, 1, 0.8), end: Color4.create(0.45, 0.85, 1, 0.8) },
      colorOverTime: main
        ? { start: Color4.create(0.6, 0.95, 1, 1), end: Color4.create(0.1, 0.3, 1, 0) }
        : { start: Color4.create(0.9, 0.95, 1, 0.9), end: Color4.create(0.6, 0.8, 1, 0) },
      initialVelocitySpeed: main ? { start: 16, end: 24 } : { start: 6, end: 10 },
      blendMode: PBParticleSystem_BlendMode.PSB_ADD,
      billboard: true,
      shape: { $case: 'cone', cone: { angle: main ? 6 : 14, radius: main ? width * 0.5 : 0.08 } },
      loop: true,
      simulationSpace: PBParticleSystem_SimulationSpace.PSS_LOCAL,
      // a soft round glow: untextured, every particle drew as a hard square (playtest frames: blocky blue boost exhaust)
      texture: { src: 'assets/images/fx/soft-dot.png' }
    })
    return { group, flame, len, width, on: 0, emitter, rate: 0 }
  })
  return { root, headlight, turret, glow, jets }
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
export const TINTS = [Color3.create(0.2, 1, 0.9), Color3.create(1, 0.6, 0.2), Color3.create(0.5, 1, 0.3), Color3.create(1, 0.35, 0.7), Color3.create(1, 0.88, 0.25)]
