// The carrier's hangar deck: where you arrive, read what's going on, and board. Each fighter has a PILOT and a
// COPILOT pad; click one to board (click your own again to leave). A board over the bay counts down the launch.
import { engine, Entity, GltfContainer, LightSource, Material, MeshCollider, MeshRenderer, TextShape, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { getPlayer } from '@dcl/sdk/players'
import { BAY, HANGAR, HANGAR_SPOTS, SPAWN } from '../shared/formation'
import { newPadWalk, Pad as PadSpot, padAt, padStep } from '../shared/pads'
import { movePlayerTo } from '~system/RestrictedActions'
import { getExplorerInformation } from '~system/Runtime'
import { Seat } from '../shared/run'
import { hudState } from './hudState'
import { fighterViews, myAddress, mySeat, phaseAge, runView } from './me'
import { COUNTDOWN_S } from '../shared/tuning'
import { send } from './net'
import { FighterModel, makeFighter, placeFighter, TINTS } from './rig'

const nameOf = (a: string) => (a ? getPlayer({ userId: a })?.name || a.slice(0, 6) : '')
export const ARRIVAL_CARD =
  'THE HOLLOW\n\nSomething has eaten the light of a garden world’s star. It sleeps in the dark ahead.\nWake it. Burn it out.\n\n' +
  'Walk onto a PILOT pad to fly, or a COPILOT pad to work a turret.\n' +
  'Mouse: point the ship   W / S: thrust / reverse   A / D: strafe\n' +
  'Space / Shift: up / down   3 / 4: roll   E: boost\n' +
  'F or click: fire   1: dodge   2: flip\n' +
  'You keep your momentum, and the star pulls: dive past it to slingshot.\n' +
  'Dodge when a tendril reaches for you. Fire when its rift opens.'

export const ARRIVAL_CARD_PHONE =
  'THE HOLLOW\n\nSomething has eaten the light of a garden world\u2019s star. It sleeps in the dark ahead.\nWake it. Burn it out.\n\n' +
  'Walk onto a PILOT pad to fly, or a COPILOT pad to work a turret.\n' +
  'Steer: joystick (inverted: pull back to climb)\n' +
  'Fire: tap the right side or F   Boost: E   Dodge: jump\n' +
  'Dodge when a tendril reaches for you. Fire when its rift opens.'

type Pad = { e: Entity; label: Entity; fighter: number; seat: Seat }
const parked: FighterModel[] = []
const pads: Pad[] = []

function pad(fighter: number, seat: Seat, x: number, z: number) {
  const e = engine.addEntity()
  const tint = TINTS[fighter]
  Transform.create(e, { position: Vector3.create(x, 0.06, z), scale: Vector3.create(2.4, 0.1, 2.4) })
  MeshRenderer.setCylinder(e)
  MeshCollider.setCylinder(e)
  Material.setPbrMaterial(e, { albedoColor: Color4.create(tint.r, tint.g, tint.b, 1), emissiveColor: tint, emissiveIntensity: 1.5 })
  const label = engine.addEntity()
  Transform.create(label, { position: Vector3.create(x, 2.2, z) })
  TextShape.create(label, { text: '', fontSize: 4, textColor: Color4.create(tint.r, tint.g, tint.b, 1) })
  pads.push({ e, label, fighter, seat })
}

export function setupHangar() {
  const h = engine.addEntity()
  Transform.create(h, { rotation: Quaternion.fromEulerDegrees(0, 180, 0) })
  GltfContainer.create(h, { src: 'assets/models/hangar.glb' })
  for (const z of [18, 36]) {
    const l = engine.addEntity()
    Transform.create(l, { position: Vector3.create((HANGAR.x0 + HANGAR.x1) / 2, HANGAR.top - 2, z) })
    LightSource.create(l, { type: LightSource.Type.Point({}), color: Color3.create(1, 0.93, 0.82), intensity: 120000, range: 45 })
  }
  HANGAR_SPOTS.forEach((s, i) => {
    parked[i] = makeFighter(TINTS[i])
    pad(i, 'pilot', s.x - 3.2, s.z - 9)
    pad(i, 'copilot', s.x + 3.2, s.z - 9)
  })
  // navigation beacons on the carrier's outside, so it reads as a ship from out in the dark: red to port (west), green
  // to starboard (east), blinking slowly; a white strobe on the bridge, a double flash every two seconds
  const beacon = (x: number, y: number, z: number, c: Color3, size: number) => {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(x, y, z), scale: Vector3.create(size, size, size) })
    MeshRenderer.setSphere(e)
    Material.setPbrMaterial(e, { albedoColor: Color4.create(c.r, c.g, c.b, 1), emissiveColor: c, emissiveIntensity: 12 })
    return { e, size }
  }
  const port = beacon(HANGAR.x0 - 6, HANGAR.top + 4.6, HANGAR.z1 + 4, Color3.create(1, 0.15, 0.1), 1.2)
  const starboard = beacon(HANGAR.x1 + 6, HANGAR.top + 4.6, HANGAR.z1 + 4, Color3.create(0.15, 1, 0.3), 1.2)
  const strobe = beacon((HANGAR.x0 + HANGAR.x1) / 2, HANGAR.top + 11, HANGAR.z0 + 9, Color3.create(1, 1, 1), 1.5)
  engine.addSystem(() => {
    const t = Date.now() / 1000
    const on = (b: { e: Entity; size: number }, lit: boolean) => {
      const want = lit ? b.size : 0
      const tr = Transform.getMutable(b.e)
      if (tr.scale.x !== want) tr.scale = Vector3.create(want, want, want)
    }
    on(port, t % 1.6 < 0.9)
    on(starboard, t % 1.6 < 0.9)
    const ph = t % 2
    on(strobe, ph < 0.08 || (ph > 0.22 && ph < 0.3))
  })

  // the board over the bay, facing the deck
  const board = engine.addEntity()
  Transform.create(board, { position: Vector3.create((BAY.x0 + BAY.x1) / 2, BAY.top - 1.6, BAY.z - 1.2) })
  TextShape.create(board, { text: '', fontSize: 9, textColor: Color4.create(1, 0.78, 0.35, 1) })

  // everyone starts on the deck, wherever the explorer put them
  movePlayerTo({ newRelativePosition: Vector3.create(SPAWN.x, SPAWN.y, SPAWN.z), cameraTarget: Vector3.create(SPAWN.x, 2, BAY.z) }).catch(() => {})
  hudState.card = ARRIVAL_CARD
  getExplorerInformation({}).then((e) => {
    if (e.platform === 'mobile') hudState.card = ARRIVAL_CARD_PHONE
  }).catch(() => {})
  hudState.cardUntil = Date.now() + 16000
  hudState.mode = 'hangar'

  // walk onto a pad to claim its seat; step off it before launch to give it up (shared/pads.ts)
  let walk = newPadWalk()
  const padSpots: PadSpot[] = pads.map((p) => {
    const t = Transform.get(p.e).position
    return { fighter: p.fighter, seat: p.seat, x: t.x, z: t.z }
  })
  engine.addSystem(() => {
    const me = Transform.getOrNull(engine.PlayerEntity)
    const onDeck = hudState.mode === 'hangar' || hudState.mode === 'none'
    if (me && onDeck) {
      const s = mySeat()
      const r = padStep(walk, padAt(me.position, padSpots), Date.now() / 1000, padSpots, s ? { fighter: s.fighterId, seat: s.seat } : null, runView()?.phase ?? 'waiting')
      walk = r.state
      if (r.intent?.kind === 'board') send({ kind: 'board', fighter: r.intent.fighter, seat: r.intent.seat })
      else if (r.intent?.kind === 'leave') send({ kind: 'leave' })
    } else walk = newPadWalk()
  })

  engine.addSystem(() => {
    const rv = runView()
    const fv = fighterViews()
    const me = myAddress()
    // with no run from the server yet, the fighters still sit on the deck
    HANGAR_SPOTS.forEach((s, i) => {
      const f = fv[i]
      const inHangar = !f || f.state === 'hangar'
      placeFighter(parked[i], inHangar ? { ...s, yaw: 0, pitch: 0, bank: 0 } : null, false)
    })
    for (const p of pads) {
      const f = fv[p.fighter]
      if (!f) continue
      const who = p.seat === 'pilot' ? f.pilot : f.copilot
      const open = !who && (p.seat === 'pilot' ? f.state === 'hangar' : !!f.pilot && f.state !== 'down' && f.state !== 'out')
      const text = `${p.seat === 'pilot' ? 'PILOT' : 'COPILOT'}\n${who === me ? 'YOU' : who ? nameOf(who) : open ? 'free' : '—'}`
      if (TextShape.get(p.label).text !== text) TextShape.getMutable(p.label).text = text
      const t = Transform.getMutable(p.e)
      const k = open || who === me ? 1 : 0.6
      t.scale = Vector3.create(2.4 * k, 0.1, 2.4 * k)
    }
    let text = rv ? 'BOARD A FIGHTER' : 'CONNECTING TO THE CARRIER…'
    if (rv?.phase === 'countdown') text = `LAUNCH IN ${Math.max(0, Math.ceil(COUNTDOWN_S - phaseAge()))}`
    else if (rv?.phase === 'launching') text = 'LAUNCHING'
    else if (rv?.phase === 'fighting') text = 'SQUADRON OUT — BOARD A FREE FIGHTER TO JOIN'
    else if (rv?.phase === 'won') text = 'THE STAR BURNS AGAIN'
    else if (rv?.phase === 'lost') text = 'THE STAR IS LOST'
    if (TextShape.get(board).text !== text) TextShape.getMutable(board).text = text
  })
}
