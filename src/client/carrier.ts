// The carrier as you see it: the giant starship (assets/models/carrier.glb) the hangar is a section of, everything
// aboard it hung from one root so it moves as a piece. Once your fighter is out it leaves on your screen (shared/
// carrier.ts): its four engines flare, it pulls away east and jumps out in a flash; shot down or the fight over, it
// jumps back in. Only for people flying: anyone on the deck is aboard, and for them it never moves.
import {
  engine, Entity, GltfContainer, Material, MeshRenderer, ParticleSystem, PBParticleSystem_BlendMode, PBParticleSystem_SimulationSpace,
  Transform
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { ARENA } from '../shared/arena'
import { Carrier, carrierPose, carrierStep, CarrierMode, carrierWanted, newCarrier } from '../shared/carrier'
import { SHIFT } from '../shared/museum'
import { play } from './audio'
import { hudState } from './hudState'
import { t } from './lang'
import { fighterViews, mySeat, phaseAge, runView } from './me'

const MID = ARENA.sceneMax / 2
/** What it squashes toward as it jumps: the middle of its hull. */
const PIVOT = { y: 25, z: 28 }
/** Its four engines' mouths (carrier.py: x SX0 - 77, z 16 / 40, y 10 / 25), firing west. */
const ENGINES = [16, 40].flatMap((z) => [10, 25].map((y) => ({ x: MID - 297, y, z })))

let root: Entity | undefined
let state: Carrier = newCarrier()

/** The entity everything aboard hangs from. At rest it sits at the origin, so children keep scene coordinates. */
export function carrierRoot(): Entity {
  if (!root) {
    root = engine.addEntity()
    Transform.create(root, {})
  }
  return root
}
/** Home, leaving, gone or arriving, on this screen. */
export const carrierMode = (): CarrierMode => state.mode

export function setupCarrier() {
  const r = carrierRoot()
  const ship = engine.addEntity()
  Transform.create(ship, { parent: r, position: Vector3.create(SHIFT, 0, 0), rotation: Quaternion.fromEulerDegrees(0, 180, 0) })
  GltfContainer.create(ship, { src: 'assets/models/carrier.glb' })

  // the engines: a flame out of each, and a stream of exhaust when they burn hard
  const flames = ENGINES.map((at) => {
    const flame = engine.addEntity()
    Transform.create(flame, { parent: r, position: Vector3.create(at.x, at.y, at.z), rotation: Quaternion.fromEulerDegrees(0, 0, 90) })
    MeshRenderer.setCylinder(flame, 0.5, 0.1)
    const hot = Color3.create(0.3, 0.85, 1)
    Material.setPbrMaterial(flame, { albedoColor: Color4.create(hot.r, hot.g, hot.b, 1), emissiveColor: hot, emissiveIntensity: 3, castShadows: false })
    const exhaust = engine.addEntity()
    Transform.create(exhaust, { parent: r, position: Vector3.create(at.x - 2, at.y, at.z), rotation: Quaternion.fromEulerDegrees(0, -90, 0) })
    ParticleSystem.create(exhaust, {
      active: false,
      rate: 0,
      maxParticles: 160,
      lifetime: 1.1,
      gravity: 0,
      initialSize: { start: 5, end: 8 },
      sizeOverTime: { start: 1, end: 0.2 },
      initialColor: { start: Color4.create(0.55, 0.95, 1, 0.9), end: Color4.create(0.3, 0.7, 1, 0.9) },
      colorOverTime: { start: Color4.create(0.6, 0.95, 1, 1), end: Color4.create(0.1, 0.3, 1, 0) },
      initialVelocitySpeed: { start: 40, end: 60 },
      blendMode: PBParticleSystem_BlendMode.PSB_ADD,
      billboard: true,
      shape: { $case: 'cone', cone: { angle: 8, radius: 6 } },
      loop: true,
      simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
      // a soft round glow: untextured, every particle drew as a hard square (playtest frames: blocky blue boost exhaust)
      texture: { src: 'assets/images/fx/soft-dot.png' }
    })
    return { flame, exhaust, rate: 0 }
  })

  // the jump's flash: a long white-blue streak along the hull
  const flash = engine.addEntity()
  Transform.create(flash, { position: Vector3.create(MID + 60, PIVOT.y, PIVOT.z), scale: Vector3.Zero() })
  MeshRenderer.setSphere(flash)
  const fc = Color3.create(0.8, 0.95, 1)
  Material.setPbrMaterial(flash, { albedoColor: Color4.create(fc.r, fc.g, fc.b, 1), emissiveColor: fc, emissiveIntensity: 8, castShadows: false })

  let last = Date.now()
  engine.addSystem(() => {
    const now = Date.now()
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    // it's needed unless you're out flying (shared/carrier.ts carrierWanted)
    const seat = mySeat()
    const mine = seat ? fighterViews()[seat.fighterId] : undefined
    const phase = runView()?.phase ?? 'waiting'
    const wantHome = carrierWanted(mine?.state, phase, phase === 'won' ? phaseAge() : 0)
    const was = state.mode
    state = carrierStep(state, wantHome, dt)
    if (state.mode !== was) {
      if (state.mode === 'leaving') play('carrier', 'fx_depart', 0.9)
      if (state.mode === 'arriving') play('carrier', 'fx_arrive', 0.9)
      // the carrier on the radio: it jumps out behind you, so you hear it go (shot down, index.ts adds its line under
      // SHOT DOWN while it's back for you)
      if (state.mode === 'leaving') {
        hudState.banner = t('carrierJump')
        hudState.bannerIcon = 'radio'
        hudState.bannerUntil = now + 4000
      }
    }
    const p = carrierPose(state)

    const tr = Transform.getMutable(r)
    const sq = p.visible ? p.squash : 0
    const pos = Vector3.create(p.dx, PIVOT.y * (1 - sq), PIVOT.z * (1 - sq))
    const scale = Vector3.create(p.visible ? 1 : 0, sq, sq)
    if (!Vector3.equals(tr.position, pos) || !Vector3.equals(tr.scale, scale)) {
      tr.position = pos
      tr.scale = scale
    }

    const flick = 1 + 0.08 * Math.sin(now / 1000 * 31)
    for (const f of flames) {
      const l = p.burn > 0 ? (6 + 60 * p.burn * p.burn) * flick : 0
      const w = 14 * (0.75 + 0.25 * p.burn)
      const ft = Transform.getMutable(f.flame)
      ft.scale = Vector3.create(w, l, w)
      ft.position = Vector3.create(ENGINES[flames.indexOf(f)].x - l / 2, ft.position.y, ft.position.z)
      const rate = p.burn > 0.4 && p.visible ? Math.round(p.burn * 6) * 15 : 0
      if (rate !== f.rate) {
        f.rate = rate
        const ps = ParticleSystem.getMutable(f.exhaust)
        ps.active = rate > 0
        ps.rate = rate
      }
    }

    const fl = p.flash
    const ftr = Transform.getMutable(flash)
    const want = Vector3.create(fl * 380, fl * 30, fl * 30)
    if (!Vector3.equals(ftr.scale, want)) {
      ftr.scale = want
      ftr.position = Vector3.create(MID + 60 + p.dx, PIVOT.y, PIVOT.z)
    }
  })
}
