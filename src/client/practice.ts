// The practice flight on the splash (playtest: "a ship flying simulator that lets you get the hang of the controls"):
// your own fighter, alone, in endless space (shared/splash.ts wrapPractice), with the real flight model, camera,
// thrusters and sounds, but no gravity, nothing to hit, and nothing sent to the server. It also tells the HUD which
// keys to light (shared/keyboard.ts) and what you're doing.
import { Color3 } from '@dcl/sdk/math'
import { Billboard, BillboardMode, engine, Entity, GltfContainer, inputSystem, InputAction, Material, MaterialTransparencyMode, MeshRenderer, Transform } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { ARENA } from '../shared/arena'
import { chaseCam, Cam } from '../shared/camera'
import { newTaps, onTaps, Taps } from '../shared/doubleTap'
import { newFire, stepFire, FireState } from '../shared/fire'
import { Flight, newFlight, rolling, stepFlight, touchesStar } from '../shared/flight'
import { stickPitch } from '../shared/controls'
import { Key } from '../shared/i18n'
import { jetLevels } from '../shared/jets'
import { Action, litActions } from '../shared/keyboard'
import { grownRadius, haloFade, practicePlanet, silhouetteRadius, practiceStart, PRACTICE_SKY_T0 } from '../shared/practiceSky'
import { RING, throughRing, wrapPractice } from '../shared/splash'
import { TURN_RATE } from '../shared/tuning'
import { add, dist, scale, Vec3 } from '../shared/vec'
import { play, sfx } from './audio'
import { boomView, crashHere, myBoom } from './explosion'
import { view } from './dark'
import { fireLocal } from './guns'
import { hudState } from './hudState'
import { readInput } from './input'
import { FighterModel, makeFighter, placeCamera, placeFighter, setJets } from './rig'

const DEG_PER_PX = 0.35 // as the pilot's
const C = ARENA.center
/** What the HUD shows: the lit keys, and the latest thing you did (an i18n key and the action it belongs to). */
export const practice = { lit: [] as Action[], doing: '' as Key | '', doingAction: '' as Action | '', carrierM: 0, readyAt: 0 }
let onReady: () => void = () => {}
/** What to do when they fly through the ring (the splash moves on to the carrier). */
export const whenReady = (cb: () => void) => (onReady = cb)
let onCrashed: () => void = () => {}
/** What to do when a training flight ends in the sun (the splash takes you back to the deck). */
export const whenCrashed = (cb: () => void) => (onCrashed = cb)
/** Seconds the camera holds on your blast before training ends. */
const CRASH_HOLD_S = 3.2
const NAMES: Record<Action, Key> = {
  fwd: 'actThrust', back: 'actReverse', left: 'actStrafeL', right: 'actStrafeR', up: 'actUp', down: 'actDown',
  rollL: 'actRollL', rollR: 'actRollR', boost: 'actBoost', fire: 'actFire', dodge: 'actDodge', flip: 'actFlip',
  mouse: 'actAim', click: 'actFire'
}

// orbitHold: drag stays off until you touch thrust, strafe, climb or boost, so the starting orbit holds (practiceSky.ts)
let p: { flight: Flight; cam: Cam | null; fire: FireState; taps: Taps; model: FighterModel; boosting: boolean; held: Record<string, number>; doingAt: number; orbitHold: boolean; crashedAt: number } | null = null
let model: FighterModel | null = null

// the ring in front of the carrier's bay: gold segments round a circle, facing north, practice only
const ringParts: Entity[] = []
function showRing(on: boolean) {
  if (!ringParts.length)
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2
      const e = engine.addEntity()
      Transform.create(e, {
        position: Vector3.create(RING.c.x + Math.cos(a) * RING.r, RING.c.y + Math.sin(a) * RING.r, RING.c.z),
        rotation: Quaternion.fromEulerDegrees(0, 0, (a * 180) / Math.PI),
        scale: Vector3.Zero()
      })
      MeshRenderer.setBox(e)
      Material.setPbrMaterial(e, { albedoColor: Color4.create(1, 0.8, 0.3, 1), emissiveColor: Color3.create(1, 0.75, 0.25), emissiveIntensity: 6 })
      ringParts.push(e)
    }
  const t = Date.now() / 1000
  ringParts.forEach((e, k) => {
    const pulse = 1 + 0.25 * Math.sin(t * 4 - k * 0.5)
    Transform.getMutable(e).scale = on ? Vector3.create(1.2 * pulse, 3.4, 1.2 * pulse) : Vector3.Zero()
  })
}

// the practice sky's planet (shared/practiceSky.ts): it circles the sun, and pulls
let planet: Entity | null = null
let halo: Entity | null = null
let skyT0 = 0
const PLANET_MODEL_R = 90 // planet_terrestrial.glb's radius
/** The planet as it is now, grown by how near the ship is (LIV-243; shared/practiceSky.ts grownRadius): what you see
 *  and what you can hit are the same size. */
function planetNow(t: number, ship: Vec3) {
  const b = practicePlanet(t)
  return { ...b, r: grownRadius(dist(ship, b.c)) }
}
function showPlanet(t: number | null, ship?: Vec3) {
  if (!planet) {
    planet = engine.addEntity()
    Transform.create(planet, { scale: Vector3.Zero() })
    GltfContainer.create(planet, { src: 'assets/models/planet_terrestrial.glb' })
  }
  if (!halo) {
    // its atmosphere (LIV-243): a glowing limb of air round its outline, a disc that always faces you
    halo = engine.addEntity()
    Transform.create(halo, { scale: Vector3.Zero() })
    MeshRenderer.setPlane(halo)
    const tex = Material.Texture.Common({ src: 'assets/images/atmosphere_halo.png' })
    Material.setPbrMaterial(halo, {
      texture: tex, emissiveTexture: tex, emissiveColor: Color3.create(0.5, 0.85, 1), emissiveIntensity: 1.1,
      transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND, castShadows: false
    })
    Billboard.create(halo, { billboardMode: BillboardMode.BM_ALL })
  }
  const tr = Transform.getMutable(planet)
  if (t === null) {
    tr.scale = Vector3.Zero()
    Transform.getMutable(halo).scale = Vector3.Zero()
    view.planet = null
    return
  }
  const b = ship ? planetNow(t, ship) : practicePlanet(t)
  view.planet = b.c
  const k = b.r / PLANET_MODEL_R
  tr.position = Vector3.create(b.c.x, b.c.y, b.c.z)
  tr.scale = Vector3.create(k, k, k)
  tr.rotation = Quaternion.fromEulerDegrees(0, t * 6, 0)
  // the halo: sized to the planet's outline from where the camera is (perspective), fading as you sink into the air;
  // its texture puts the outline at 1/1.18 of the disc's radius
  const camAt = Transform.getOrNull(engine.CameraEntity)?.position
  const h = Transform.getMutable(halo!)
  if (camAt) {
    const d = dist(camAt, b.c)
    const fade = haloFade(d - b.r)
    const sz = fade > 0.01 && d > b.r * 1.001 ? 2 * 1.18 * Math.min(silhouetteRadius(b.r, d), b.r * 6) * (0.85 + 0.15 * fade) : 0
    h.position = Vector3.create(b.c.x, b.c.y, b.c.z)
    h.scale = Vector3.create(sz, sz, sz)
  } else h.scale = Vector3.Zero()
}

export function startPractice() {
  if (!model) model = makeFighter(0)
  skyT0 = Date.now() / 1000 - PRACTICE_SKY_T0 // the planet starts out ahead, in view
  // already in orbit round the sun (playtest: "on a path to orbit around the sun, not crash into it")
  const s = practiceStart()
  const flight = { ...newFlight(s.pos, s.yaw, 0), vel: s.vel, speed: Math.hypot(s.vel.x, s.vel.y, s.vel.z) }
  p = { flight, cam: null, fire: newFire(), taps: newTaps(), model, boosting: false, held: {}, doingAt: 0, orbitHold: true, crashedAt: 0 }
}
export function stopPractice() {
  if (p) placeFighter(p.model, null)
  showRing(false)
  showPlanet(null)
  view.at = view.cam = view.look = null
  p = null
  practice.lit = []
  hudState.jets = null
  hudState.turning = 0
  practice.doing = ''
}

export function setupPractice() {
  engine.addSystem((dt) => {
    if (!p || dt <= 0) return
    const now = Date.now()
    // flown into the sun (playtest: "crashing into the sun during your training flight shows the explosion and ends
    // your test flight"): the ship's in pieces, the camera draws back from the blast, then you're back on the deck
    if (p.crashedAt) {
      const since = (now - p.crashedAt) / 1000
      const v = boomView(myBoom.at ?? p.flight.pos, since)
      placeCamera(v.pos, v.look)
      if (since >= CRASH_HOLD_S) {
        const done = onCrashed
        stopPractice()
        done()
      }
      return
    }
    const i = readInput(hudState.phone)
    const m = DEG_PER_PX / (TURN_RATE * dt)
    const yaw = Math.max(-1, Math.min(1, i.mouseDx * m + i.keyYaw))
    const pitch = stickPitch(i.mouseDy, -i.keyPitch, m)
    const tap = onTaps(p.taps, now / 1000, i.leftDown, i.rightDown)
    p.taps = tap.state
    const dodge = tap.roll ?? (i.dodge ? 'right' : null)
    hudState.turning = Math.min(1, Math.abs(yaw) + Math.abs(pitch))
    const before = p.flight
    if (i.thrust || i.strafe || i.lift || i.boost) p.orbitHold = false
    // the sun's pull and the planet's: practice your slingshots
    const skyT = now / 1000 - skyT0
    showPlanet(skyT, before.pos)
    let f = stepFlight(
      before,
      { yaw, pitch, roll: i.roll, thrust: i.thrust, lift: i.lift, strafe: i.strafe, boost: i.boost, dodge, uTurn: i.uTurn },
      { gravity: 1, steer: 1, drag: { x: 0, y: 0, z: 0 }, bodies: [planetNow(skyT, before.pos)], dragScale: p.orbitHold ? 0 : 1 },
      dt
    )
    const wrapped = wrapPractice(f.pos)
    const jumped = wrapped !== f.pos
    if (jumped) {
      f = { ...f, pos: wrapped }
      p.cam = null // a cut, not a sweep across the arena
    }
    p.flight = f
    if (touchesStar(f.pos)) {
      p.crashedAt = now
      crashHere(f.pos)
      placeFighter(p.model, null)
      hudState.jets = null
      practice.lit = []
      play('voice', `assets/sounds/vo/${hudState.lang}/down.mp3`, 1)
      return
    }
    // the ring: fly through it to prove you're ready
    showRing(true)
    practice.carrierM = Math.round(Math.hypot(f.pos.x - RING.c.x, f.pos.y - RING.c.y, f.pos.z - RING.c.z) / 10) * 10
    if (!jumped && throughRing(before.pos, f.pos)) {
      practice.readyAt = now
      sfx('fx_crit', 0.9)
      sfx('core_open', 0.8)
      const go = onReady
      stopPractice()
      go()
      return
    }
    // sounds, as the pilot's
    if (rolling(f) && !rolling(before)) sfx('fx_roll', 0.7)
    const boosting = i.boost && !before.tank.locked && before.tank.level > 0
    if (boosting && !p.boosting) sfx('fx_boost', 0.7)
    p.boosting = boosting
    if (i.uTurn) sfx('fx_uturn', 0.7)
    // draw it, its thrusters, and the camera
    const spin = rolling(f) ? (1 - f.rollT / 0.6) * 360 * f.rollDir : 0
    placeFighter(p.model, { ...f.pos, yaw: f.yaw, pitch: f.pitch, bank: f.bank + spin })
    const jets = jetLevels({ thrust: i.thrust, strafe: i.strafe, lift: i.lift, roll: i.roll, boost: boosting })
    setJets(p.model, jets, dt, { yaw, pitch })
    hudState.jets = jets
    p.cam = chaseCam(p.cam, { ...f.pos, yaw: f.yaw, pitch: f.pitch, bank: f.bank, seq: 0, t: 0 }, f.speed, dt)
    placeCamera(p.cam.pos, p.cam.look, p.cam.up)
    // the radar (dark.ts) works off this: the carrier is its gold dot
    view.at = { ...f.pos, yaw: f.yaw }
    view.cam = p.cam.pos
    view.look = p.cam.look
    // practice shots: the real bolt and sound, nothing to hit
    const shot = stepFire(p.fire, i.fire, i.fireHeld, dt)
    p.fire = shot.state
    if (shot.shoot) fireLocal(add(f.pos, scale(f.fwd, 5)), p.cam.pos, p.cam.look, Color3.create(0.3, 1, 0.9))
    // the keys to light: taps (dodge, flip) and mouse moves held a moment so they're seen
    const hold = (k: string, on: boolean, ms: number) => {
      if (on) p!.held[k] = now + ms
      return now < (p!.held[k] ?? 0)
    }
    const lit = litActions({
      thrust: i.thrust, strafe: i.strafe, lift: i.lift, roll: i.roll, boost: i.boost,
      fKey: inputSystem.isPressed(InputAction.IA_SECONDARY), click: inputSystem.isPressed(InputAction.IA_POINTER),
      mouse: hold('mouse', Math.abs(i.mouseDx) + Math.abs(i.mouseDy) > 1, 250),
      dodge: hold('dodge', !!dodge, 400), flip: hold('flip', i.uTurn, 400)
    })
    // what you're doing: the newest key to light (aiming only when nothing else is pressed), lingering a moment
    const fresh = lit.filter((a) => !practice.lit.includes(a) && a !== 'mouse')
    const pick = fresh[fresh.length - 1] ?? (lit.length === 1 && lit[0] === 'mouse' && !practice.doing ? 'mouse' : '')
    if (pick) {
      practice.doing = NAMES[pick]
      practice.doingAction = pick
      p.doingAt = now
    } else if (!lit.length && now - p.doingAt > 1500) practice.doing = ''
    practice.lit = lit
  })
}
