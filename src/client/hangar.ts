// The carrier's hangar deck: where you arrive, read what's going on, and board. Each fighter has a PILOT and a
// COPILOT pad; click one to board (click your own again to leave). A board over the bay counts down the launch.
import { Billboard, BillboardMode, engine, Entity, GltfContainer, GltfNodeModifiers, LightSource, Material, MaterialTransparencyMode, MeshCollider, MeshRenderer, TextShape, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { getPlayer } from '@dcl/sdk/players'
import { BAY, boardSpot, HANGAR, HANGAR_SPOTS, padSpot, SPAWN } from '../shared/formation'
import { newPadWalk, Pad as PadSpot, padAt, padStep } from '../shared/pads'
import { movePlayerTo } from '~system/RestrictedActions'
import { getExplorerInformation } from '~system/Runtime'
import { Seat } from '../shared/run'
import { hudState } from './hudState'
import { t as say } from './lang'
import { fighterViews, myAddress, mySeat, phaseAge, runView } from './me'
import { COUNTDOWN_S } from '../shared/tuning'
import { SHIFT } from '../shared/museum'
import { BOOTHS, boothAt, boothFacing, boothStep, newBooth } from '../shared/booth'
import { RUN_S, scramble } from '../shared/scramble'
import { carrierMode, carrierRoot } from './carrier'
import { onTrainingDone, splashReplay } from './splash'
import { send } from './net'
import { FighterModel, makeFighter, placeFighter, TINTS } from './rig'

const nameOf = (a: string) => (a ? getPlayer({ userId: a })?.name || a.slice(0, 6) : '')
// The controls: the practice flight shows them (tools/keyboard.py draws the keyboard, per language); on the deck
// without a seat); phones get a short card (i18n phoneCard) instead. The backstory isn't told here (it's in the video).

type Pad = { e: Entity; glow: Entity; band: Entity; label: Entity; tag: Entity; icon: Entity; iconOn: boolean | null; shown: boolean; fighter: number; seat: Seat }
const parked: FighterModel[] = []
const pads: Pad[] = []

// a Flight Training booth: a dark frame with cyan trim, open to the deck, a glowing ring on its floor, the fighter on
// its back wall and its name over the opening
function booth(x: number, z: number, yaw: number) {
  // one piece, turned to face into the deck
  const parent = engine.addEntity()
  Transform.create(parent, { parent: carrierRoot(), position: Vector3.create(x, 0, z), rotation: Quaternion.fromEulerDegrees(0, yaw, 0) })
  const part = (px: number, py: number, pz: number, sx: number, sy: number, sz: number, glow = false) => {
    const e = engine.addEntity()
    Transform.create(e, { parent, position: Vector3.create(px, py, pz), scale: Vector3.create(sx, sy, sz) })
    MeshRenderer.setBox(e)
    MeshCollider.setBox(e)
    const c = glow ? Color3.create(0.35, 1, 0.92) : Color3.create(0.16, 0.18, 0.21)
    Material.setPbrMaterial(e, { albedoColor: Color4.create(c.r, c.g, c.b, 1), emissiveColor: c, emissiveIntensity: glow ? 2.2 : 0.15, metallic: 0.6, roughness: 0.4 })
  }
  part(0, 1.7, -1.9, 3.8, 3.4, 0.2) // back
  part(-1.9, 1.7, 0, 0.2, 3.4, 3.8) // sides
  part(1.9, 1.7, 0, 0.2, 3.4, 3.8)
  part(0, 3.45, 0, 4, 0.2, 4) // roof
  part(0, 3.32, 1.9, 3.8, 0.06, 0.06, true) // trim round the opening
  part(-1.82, 1.7, 1.9, 0.06, 3.4, 0.06, true)
  part(1.82, 1.7, 1.9, 0.06, 3.4, 0.06, true)
  const ring = engine.addEntity()
  Transform.create(ring, { parent, position: Vector3.create(0, 0.02, 0), scale: Vector3.create(3, 0.02, 3) })
  MeshRenderer.setCylinder(ring)
  Material.setPbrMaterial(ring, { albedoColor: Color4.create(0.1, 0.5, 0.5, 1), emissiveColor: Color3.create(0.3, 1, 0.9), emissiveIntensity: 0.8 })
  const screen = engine.addEntity()
  Transform.create(screen, { parent, position: Vector3.create(0, 1.9, -1.77), rotation: Quaternion.fromEulerDegrees(0, 180, 0), scale: Vector3.create(1.6, 1.6, 1) })
  MeshRenderer.setPlane(screen)
  const tex = Material.Texture.Common({ src: 'assets/images/icons/fighter-on.png' })
  Material.setPbrMaterial(screen, { texture: tex, emissiveTexture: tex, emissiveColor: Color3.White(), emissiveIntensity: 0.9, transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND })
  const sign = engine.addEntity()
  Transform.create(sign, { parent, position: Vector3.create(0, 3.9, 1.9), rotation: Quaternion.fromEulerDegrees(0, 180, 0) })
  TextShape.create(sign, { text: say('flightTraining'), fontSize: 2.4, textColor: Color4.create(0.4, 1, 0.92, 1), outlineWidth: 0.1, outlineColor: Color3.create(0, 0, 0) })
  boothSigns.push(sign)
}
const boothSigns: Entity[] = []

// a pad is a low metal disc with a segmented ring glowing in its fighter's colour (tools/blender/pads.py, after the
// playtest mockups); stand on it and the ring blazes, the inner circles light up and a hologram band rises round you
function pad(fighter: number, seat: Seat, x: number, z: number) {
  const tint = TINTS[fighter]
  const e = engine.addEntity()
  Transform.create(e, { parent: carrierRoot(), position: Vector3.create(x, 0, z), rotation: Quaternion.fromEulerDegrees(0, 180, 0) })
  GltfContainer.create(e, { src: `assets/models/pad_${fighter}.glb` })
  const glow = engine.addEntity()
  Transform.create(glow, { parent: carrierRoot(), position: Vector3.create(x, 0, z), rotation: Quaternion.fromEulerDegrees(0, 180, 0), scale: Vector3.Zero() })
  GltfContainer.create(glow, { src: `assets/models/pad_${fighter}_on.glb` })
  // the hologram band, turning slowly round you (playtest)
  const band = engine.addEntity()
  Transform.create(band, { parent: carrierRoot(), position: Vector3.create(x, 0, z), scale: Vector3.Zero() })
  GltfContainer.create(band, { src: `assets/models/pad_${fighter}_band.glb` })
  // beside it, turned to whoever's looking: its icon (the seat, the turret: the playtest icon set) over its name and state
  const tag = engine.addEntity()
  Transform.create(tag, { parent: carrierRoot(), position: Vector3.create(x + (seat === 'pilot' ? -1.9 : 1.9), 1.4, z) })
  Billboard.create(tag, { billboardMode: BillboardMode.BM_Y })
  const icon = engine.addEntity()
  Transform.create(icon, { parent: tag, position: Vector3.create(0, 0.62, 0), scale: Vector3.create(0.85, 0.85, 1) })
  MeshRenderer.setPlane(icon)
  const label = engine.addEntity()
  Transform.create(label, { parent: tag, position: Vector3.create(0, -0.12, 0) })
  TextShape.create(label, { text: '', fontSize: 2.3, textColor: Color4.create(tint.r, tint.g, tint.b, 1), outlineWidth: 0.12, outlineColor: Color3.create(0, 0, 0) })
  pads.push({ e, glow, band, label, tag, icon, iconOn: null, shown: true, fighter, seat })
}

// the hangar's structure in hangar.glb (tools/blender/hangar.py's boxes, top-level nodes), darkened for the scramble
const STRUCTURE = ['deck', 'back', 'left', 'left.001', 'leftLintel', 'right', 'right.001', 'rightLintel', 'ceiling', 'lintel', 'pillarL', 'pillarR',
  'passage', 'passage.001', 'passage.002', 'passage.003', 'passageTop', 'passageTop.001']

export function setupHangar() {
  const h = engine.addEntity()
  // (authored round a middle of 512: moved to this scene's middle)
  Transform.create(h, { parent: carrierRoot(), position: Vector3.create(SHIFT, 0, 0), rotation: Quaternion.fromEulerDegrees(0, 180, 0) })
  GltfContainer.create(h, { src: 'assets/models/hangar.glb' })
  // the overhead lamps, and the white light they give, on their own: they go out for the scramble
  const lamps = engine.addEntity()
  Transform.create(lamps, { parent: carrierRoot(), position: Vector3.create(SHIFT, 0, 0), rotation: Quaternion.fromEulerDegrees(0, 180, 0) })
  GltfContainer.create(lamps, { src: 'assets/models/hangar_lamps.glb' })
  const white: Entity[] = []
  for (const z of [18, 36]) {
    const l = engine.addEntity()
    Transform.create(l, { parent: carrierRoot(), position: Vector3.create((HANGAR.x0 + HANGAR.x1) / 2, HANGAR.top - 2, z) })
    LightSource.create(l, { type: LightSource.Type.Point({}), color: Color3.create(1, 0.93, 0.82), intensity: 120000, range: 45 })
    white.push(l)
  }
  // the scramble's lighting (playtest: "the overhead lights of the carrier go out, and a bunch of cyberpunk-looking
  // uplighting and accent lighting makes the interior of the carrier look much more dark and futuristic"): magenta neon
  // along the walls' feet, cyan uplights, a violet glow under each fighter (hangar_accents.glb), and coloured light low
  // across the deck from its corners and under the ships
  const accents = engine.addEntity()
  Transform.create(accents, { parent: carrierRoot(), position: Vector3.create(SHIFT, 0, 0), rotation: Quaternion.fromEulerDegrees(0, 180, 0), scale: Vector3.Zero() })
  GltfContainer.create(accents, { src: 'assets/models/hangar_accents.glb' })
  const neonLights: Entity[] = []
  for (const [x, z, c] of [
    [HANGAR.x0 + 3, HANGAR.z0 + 3, Color3.create(1, 0.17, 0.84)], [HANGAR.x1 - 3, HANGAR.z0 + 3, Color3.create(1, 0.17, 0.84)],
    [SPAWN.x - 14, 27, Color3.create(0.17, 0.94, 1)], [SPAWN.x + 14, 27, Color3.create(0.17, 0.94, 1)]
  ] as [number, number, Color3][]) {
    const l = engine.addEntity()
    Transform.create(l, { parent: carrierRoot(), position: Vector3.create(x, 0.6, z) })
    LightSource.create(l, { type: LightSource.Type.Point({}), color: c, intensity: 60000, range: 32, active: false })
    neonLights.push(l)
  }
  let darkNow = false
  let ranFor = '' // the countdown we've already run for
  engine.addSystem(() => {
    const rv = runView()
    const left = rv?.phase === 'countdown' ? COUNTDOWN_S - phaseAge() : Infinity
    const sc = scramble(rv?.phase ?? 'waiting', Number.isFinite(left) ? Date.now() + left * 1000 : 0, Date.now())
    if (sc.dark !== darkNow) {
      darkNow = sc.dark
      Transform.getMutable(lamps).scale = sc.dark ? Vector3.Zero() : Vector3.One()
      // the hangar itself goes dark too: its walls and ceiling glow faintly on their own, so with the lamps out they
      // stayed cream (playtest frames). A near-black metal, unlit, catching the neon, over its structure only: over the
      // whole model (an empty path) it turned the bay's force field into a solid wall and gave everything the same faint
      // glow, so the hangar lost every edge in an even purple (playtest: "somethin funky going on with dark view");
      // the launch lanes, the green trim and the field keep their own light
      if (sc.dark)
        GltfNodeModifiers.createOrReplace(h, {
          modifiers: STRUCTURE.map((path) => ({ path, material: { material: { $case: 'pbr' as const, pbr: { albedoColor: Color4.create(0.05, 0.05, 0.08, 1), metallic: 0.7, roughness: 0.32, emissiveIntensity: 0 } } } }))
        })
      else GltfNodeModifiers.deleteFrom(h)
      Transform.getMutable(accents).scale = sc.dark ? Vector3.One() : Vector3.Zero()
      for (const l of white) LightSource.getMutable(l).active = !sc.dark
      for (const l of neonLights) LightSource.getMutable(l).active = sc.dark
    }
    // the crew run for their ships (a real run: movePlayerTo with a duration animates it), ready to climb in at launch
    const s = mySeat()
    const key = rv ? `${rv.phaseAt}` : ''
    if (sc.run && s && hudState.mode === 'hangar' && ranFor !== key) {
      ranFor = key
      hudState.boarding = true
      const to = boardSpot(s.fighterId, s.seat)
      const ship = HANGAR_SPOTS[s.fighterId]
      movePlayerTo({ newRelativePosition: Vector3.create(to.x, to.y, to.z), avatarTarget: Vector3.create(ship.x, 1, ship.z), cameraTarget: Vector3.create(ship.x, 2, ship.z), duration: RUN_S - 0.4 }).catch(() => {})
    }
    if (!sc.run && rv?.phase !== 'launching') hudState.boarding = false
  })
  HANGAR_SPOTS.forEach((s, i) => {
    parked[i] = makeFighter(i)
    pad(i, 'pilot', padSpot(i, 'pilot').x, padSpot(i, 'pilot').z)
    pad(i, 'copilot', padSpot(i, 'copilot').x, padSpot(i, 'copilot').z)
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

  // the Flight Training booths at the back of the deck (shared/booth.ts): stand in one and you're in practice
  BOOTHS.forEach((b) => booth(b.x, b.z, b.yaw))

  // Metapetal's logo (playtest: "can we add a metapetal logo on the back
  // wall somewhere? same one we use for the cat cafe"): see-through round its shape, lit from within in the dim hangar
  // on both side walls, high, midway between the side rooms' doorways and the bay (playtest: "put the metapetal logo on
  // the sides and put the records on the back"); a hand's width off the wall, clear of the countdown's uplight bars
  const logoTex = Material.Texture.Common({ src: 'assets/images/metapetal-logo.png' })
  for (const [x, yaw] of [[HANGAR.x0 + 0.15, -90], [HANGAR.x1 - 0.15, 90]] as [number, number][]) {
    const logo = engine.addEntity()
    Transform.create(logo, { parent: carrierRoot(), position: Vector3.create(x, 7.6, 33), rotation: Quaternion.fromEulerDegrees(0, yaw, 0), scale: Vector3.create(7, 7, 1) })
    MeshRenderer.setPlane(logo)
    Material.setPbrMaterial(logo, {
      texture: logoTex, emissiveTexture: logoTex, emissiveColor: Color3.White(), emissiveIntensity: 0.7, roughness: 1,
      transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND, castShadows: false
    })
  }

  // the Flight Training booths: stand in one and you're in practice (restored: 69827c5, a records-wall change, deleted
  // this with the logo it rearranged, and the booths did nothing since; playtest Nov 30)
  let inBooth = newBooth()
  let lastBooth = -1 // the booth that started this practice; -1: the deck's PRACTICE button or the first visit
  onTrainingDone.cb = () => {
    // back on the deck just in front of the booth's opening, facing out across the deck (only after a booth: the PRACTICE
    // button and the first visit, which came later, leave you where you were)
    if (lastBooth < 0) return
    const b = BOOTHS[lastBooth]
    lastBooth = -1
    const f = boothFacing(b)
    inBooth = newBooth(false)
    movePlayerTo({ newRelativePosition: Vector3.create(b.x + f.x * 3.5, 0.1, b.z + f.z * 3.5), cameraTarget: Vector3.create(b.x + f.x * 20, 2, b.z + f.z * 20) }).catch(() => {})
  }
  engine.addSystem(() => {
    const me = Transform.getOrNull(engine.PlayerEntity)
    if (!me || hudState.mode !== 'hangar' || mySeat()) return
    const at = boothAt(me.position)
    const r = boothStep(inBooth, at, Date.now() / 1000)
    inBooth = r.state
    if (r.enter) {
      lastBooth = at
      splashReplay()
    }
  })

  // everyone starts on the deck, wherever the explorer put them
  movePlayerTo({ newRelativePosition: Vector3.create(SPAWN.x, SPAWN.y, SPAWN.z), cameraTarget: Vector3.create(SPAWN.x, 2, BAY.z) }).catch(() => {})


  // walk onto a pad to claim its seat; step off it before launch to give it up (shared/pads.ts)
  let walk = newPadWalk()
  // where your feet rest: drops at once to wherever you stand, creeps up slowly (0.25 m/s), so a jump or a glide reads
  // as in the air throughout, and a step up onto something just catches up
  let ground = Infinity
  const padSpots: PadSpot[] = pads.map((p) => {
    const t = Transform.get(p.e).position
    return { fighter: p.fighter, seat: p.seat, x: t.x, z: t.z }
  })
  engine.addSystem((dt) => {
    const me = Transform.getOrNull(engine.PlayerEntity)
    const onDeck = hudState.mode === 'hangar' || hudState.mode === 'none'
    if (me) ground = Math.min(me.position.y, ground === Infinity ? me.position.y : ground + 0.25 * dt)
    if (me && onDeck && !hudState.boarding) {
      const airborne = me.position.y > ground + 0.3
      const s = mySeat()
      // a hidden pad (a copilot's, no pilot yet) is just floor
      const at = padAt(me.position, padSpots)
      const r = padStep(walk, at >= 0 && pads[at].shown ? at : -1, Date.now() / 1000, padSpots, s ? { fighter: s.fighterId, seat: s.seat } : null, runView()?.phase ?? 'waiting', airborne)
      walk = r.state
      if (r.intent?.kind === 'board') send({ kind: 'board', fighter: r.intent.fighter, seat: r.intent.seat })
      else if (r.intent?.kind === 'leave') send({ kind: 'leave', why: 1 })
    } else walk = newPadWalk()
  })

  engine.addSystem(() => {
    const rv = runView()
    const fv = fighterViews()
    const me = myAddress()
    const now = Date.now() / 1000
    const mePos = Transform.getOrNull(engine.PlayerEntity)?.position
    const here = mePos && (hudState.mode === 'hangar' || hudState.mode === 'none') ? padAt(mePos, padSpots) : -1
    // with no run from the server yet, the fighters still sit on the deck
    HANGAR_SPOTS.forEach((s, i) => {
      const f = fv[i]
      // (they ride the carrier: while it's away on your screen they're out of sight with it)
      const inHangar = (!f || f.state === 'hangar') && carrierMode() === 'home'
      // floating in place on their repulsors, each a little out of step with the next
      const bob = now * 0.9 + i * 1.7
      const at = { ...s, y: s.y + 0.35 + 0.22 * Math.sin(bob), yaw: 0, pitch: 1.2 * Math.sin(bob * 0.7 + 1), bank: 1.6 * Math.sin(bob * 0.55) }
      placeFighter(parked[i], inHangar ? at : null, false)
    })
    for (const p of pads) {
      const f = fv[p.fighter]
      // a copilot's pad sits there unlit until its fighter has a pilot (playtest): grey, its icon faded, and just floor
      const shown = p.seat === 'pilot' || !!f?.pilot
      if (shown !== p.shown) {
        p.shown = shown
        GltfContainer.createOrReplace(p.e, { src: `assets/models/pad_${p.fighter}${shown ? '' : '_off'}.glb` })
        if (!shown) {
          Transform.getMutable(p.glow).scale = Vector3.Zero()
          Transform.getMutable(p.band).scale = Vector3.Zero()
          TextShape.getMutable(p.label).text = ''
          p.iconOn = null
          const tex = Material.Texture.Common({ src: `assets/images/icons/${p.seat}-white.png` })
          Material.setPbrMaterial(p.icon, {
            texture: tex, albedoColor: Color4.create(0.35, 0.38, 0.42, 0.6), emissiveColor: Color3.Black(), emissiveIntensity: 0,
            transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND, castShadows: false
          })
        }
      }
      if (!f || !shown) continue
      const who = p.seat === 'pilot' ? f.pilot : f.copilot
      const open = !who && (p.seat === 'pilot' ? f.state === 'hangar' : !!f.pilot && f.state !== 'down' && f.state !== 'out')
      const text = `${p.seat === 'pilot' ? say('pilot') : say('copilot')}\n${who === me ? say('you') : who ? nameOf(who) : open ? say('free') : '—'}`
      if (TextShape.get(p.label).text !== text) TextShape.getMutable(p.label).text = text
      // the ring of light: round you when you stand in it, round anyone who holds its seat
      const lit = here === pads.indexOf(p) || !!who
      const want = lit ? Vector3.One() : Vector3.Zero()
      const g = Transform.getMutable(p.glow)
      if (!Vector3.equals(g.scale, want)) g.scale = want
      const bt = Transform.getMutable(p.band)
      if (!Vector3.equals(bt.scale, want)) bt.scale = want
      if (lit) bt.rotation = Quaternion.fromEulerDegrees(0, 180 + ((now * 14 + p.fighter * 40) % 360), 0) // 14° a second
      if (p.iconOn !== lit) {
        p.iconOn = lit
        const tint = TINTS[p.fighter]
        const tex = Material.Texture.Common({ src: `assets/images/icons/${p.seat}${lit ? '-on' : ''}-white.png` })
        Material.setPbrMaterial(p.icon, {
          texture: tex, emissiveTexture: tex, albedoColor: Color4.create(tint.r, tint.g, tint.b, 1), emissiveColor: tint,
          emissiveIntensity: lit ? 0.7 : 0.45, transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND, castShadows: false
        })
      }
    }
    // the booths' signs in your language
    for (const sg of boothSigns) if (TextShape.get(sg).text !== say('flightTraining')) TextShape.getMutable(sg).text = say('flightTraining')
    let text = rv ? say('boardFighter') : say('connecting')
    if (rv?.phase === 'countdown') text = say('launchIn', { n: Math.max(0, Math.ceil(COUNTDOWN_S - phaseAge())) })
    else if (rv?.phase === 'launching') text = say('launching')
    else if (rv?.phase === 'fighting') text = say('squadronOut')
    else if (rv?.phase === 'won') text = say('starBurns')
    else if (rv?.phase === 'lost') text = say('starLost')
    if (TextShape.get(board).text !== text) TextShape.getMutable(board).text = text
  })
}
