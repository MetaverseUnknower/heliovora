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
import { t as say } from './lang'
import { fighterViews, myAddress, mySeat, phaseAge, runView } from './me'
import { COUNTDOWN_S } from '../shared/tuning'
import { carrierMode, carrierRoot } from './carrier'
import { send } from './net'
import { FighterModel, makeFighter, placeFighter, TINTS } from './rig'

const nameOf = (a: string) => (a ? getPlayer({ userId: a })?.name || a.slice(0, 6) : '')
// The controls: on desktop the controls panel (assets/images/controls.png, shown by the HUD while you're on the deck
// without a seat); phones get a short card (i18n phoneCard) instead. The backstory isn't told here (it's in the video).

type Pad = { e: Entity; label: Entity; fighter: number; seat: Seat }
const parked: FighterModel[] = []
const pads: Pad[] = []

function pad(fighter: number, seat: Seat, x: number, z: number) {
  const e = engine.addEntity()
  const tint = TINTS[fighter]
  Transform.create(e, { parent: carrierRoot(), position: Vector3.create(x, 0.06, z), scale: Vector3.create(2.4, 0.1, 2.4) })
  MeshRenderer.setCylinder(e)
  MeshCollider.setCylinder(e)
  Material.setPbrMaterial(e, { albedoColor: Color4.create(tint.r, tint.g, tint.b, 1), emissiveColor: tint, emissiveIntensity: 1.5 })
  const label = engine.addEntity()
  Transform.create(label, { parent: carrierRoot(), position: Vector3.create(x, 2.2, z) })
  TextShape.create(label, { text: '', fontSize: 4, textColor: Color4.create(tint.r, tint.g, tint.b, 1) })
  pads.push({ e, label, fighter, seat })
}

export function setupHangar() {
  const h = engine.addEntity()
  Transform.create(h, { parent: carrierRoot(), rotation: Quaternion.fromEulerDegrees(0, 180, 0) })
  GltfContainer.create(h, { src: 'assets/models/hangar.glb' })
  for (const z of [18, 36]) {
    const l = engine.addEntity()
    Transform.create(l, { parent: carrierRoot(), position: Vector3.create((HANGAR.x0 + HANGAR.x1) / 2, HANGAR.top - 2, z) })
    LightSource.create(l, { type: LightSource.Type.Point({}), color: Color3.create(1, 0.93, 0.82), intensity: 120000, range: 45 })
  }
  HANGAR_SPOTS.forEach((s, i) => {
    parked[i] = makeFighter(i)
    pad(i, 'pilot', s.x - 3.2, s.z - 9)
    pad(i, 'copilot', s.x + 3.2, s.z - 9)
  })
  // navigation beacons on the carrier's outside, so it reads as a ship from out in the dark: red and green either side
  // of the bay and at its stern and bow, blinking slowly; a white strobe atop the command tower (carrier.py), a double
  // flash every two seconds
  const beacon = (x: number, y: number, z: number, c: Color3, size: number) => {
    const e = engine.addEntity()
    Transform.create(e, { parent: carrierRoot(), position: Vector3.create(x, y, z), scale: Vector3.create(size, size, size) })
    MeshRenderer.setSphere(e)
    Material.setPbrMaterial(e, { albedoColor: Color4.create(c.r, c.g, c.b, 1), emissiveColor: c, emissiveIntensity: 12 })
    return { e, size }
  }
  const port = beacon(HANGAR.x0 - 6, HANGAR.top + 4.6, HANGAR.z1 + 4, Color3.create(1, 0.15, 0.1), 1.2)
  const starboard = beacon(HANGAR.x1 + 6, HANGAR.top + 4.6, HANGAR.z1 + 4, Color3.create(0.15, 1, 0.3), 1.2)
  const MIDX = (HANGAR.x0 + HANGAR.x1) / 2
  const stern = beacon(MIDX - 246, 33.2, 50, Color3.create(1, 0.15, 0.1), 2.2) // the stern block's top corner
  const bow = beacon(MIDX + 356, 16, 28, Color3.create(0.15, 1, 0.3), 2.2) // the prow's tip
  const strobe = beacon(MIDX - 37, 73, 20, Color3.create(1, 1, 1), 2.5) // atop the command tower
  engine.addSystem(() => {
    const t = Date.now() / 1000
    const on = (b: { e: Entity; size: number }, lit: boolean) => {
      const want = lit ? b.size : 0
      const tr = Transform.getMutable(b.e)
      if (tr.scale.x !== want) tr.scale = Vector3.create(want, want, want)
    }
    on(port, t % 1.6 < 0.9)
    on(starboard, t % 1.6 < 0.9)
    on(stern, t % 1.6 < 0.9)
    on(bow, t % 1.6 < 0.9)
    const ph = t % 2
    on(strobe, ph < 0.08 || (ph > 0.22 && ph < 0.3))
  })

  // the board over the bay, facing the deck
  const board = engine.addEntity()
  Transform.create(board, { parent: carrierRoot(), position: Vector3.create((BAY.x0 + BAY.x1) / 2, BAY.top - 1.6, BAY.z - 1.2) })
  TextShape.create(board, { text: '', fontSize: 9, textColor: Color4.create(1, 0.78, 0.35, 1) })

  // everyone starts on the deck, wherever the explorer put them
  movePlayerTo({ newRelativePosition: Vector3.create(SPAWN.x, SPAWN.y, SPAWN.z), cameraTarget: Vector3.create(SPAWN.x, 2, BAY.z) }).catch(() => {})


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
      // (they ride the carrier: while it's away on your screen they're out of sight with it)
      const inHangar = (!f || f.state === 'hangar') && carrierMode() === 'home'
      placeFighter(parked[i], inHangar ? { ...s, yaw: 0, pitch: 0, bank: 0 } : null, false)
    })
    for (const p of pads) {
      const f = fv[p.fighter]
      if (!f) continue
      const who = p.seat === 'pilot' ? f.pilot : f.copilot
      const open = !who && (p.seat === 'pilot' ? f.state === 'hangar' : !!f.pilot && f.state !== 'down' && f.state !== 'out')
      const text = `${p.seat === 'pilot' ? say('pilot') : say('copilot')}\n${who === me ? say('you') : who ? nameOf(who) : open ? say('free') : '—'}`
      if (TextShape.get(p.label).text !== text) TextShape.getMutable(p.label).text = text
      const t = Transform.getMutable(p.e)
      const k = open || who === me ? 1 : 0.6
      t.scale = Vector3.create(2.4 * k, 0.1, 2.4 * k)
    }
    let text = rv ? say('boardFighter') : say('connecting')
    if (rv?.phase === 'countdown') text = say('launchIn', { n: Math.max(0, Math.ceil(COUNTDOWN_S - phaseAge())) })
    else if (rv?.phase === 'launching') text = say('launching')
    else if (rv?.phase === 'fighting') text = say('squadronOut')
    else if (rv?.phase === 'won') text = say('starBurns')
    else if (rv?.phase === 'lost') text = say('starLost')
    if (TextShape.get(board).text !== text) TextShape.getMutable(board).text = text
  })
}
