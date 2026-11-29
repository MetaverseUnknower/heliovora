// The pilot: reads the stick, flies the fighter (free flight, the star's pull, a tendril's grip), drives the chase
// camera, fires, judges its own flare and corona hits, and reports its pose ten times a second.
import { pitchFromMouse } from '../shared/settings'
import { cutActive } from './riftCut'
import { Color3 } from '@dcl/sdk/math'
import { ARENA } from '../shared/arena'
import { chaseCam, Cam } from '../shared/camera'
import { newTaps, onTaps, Taps } from '../shared/doubleTap'
import { newFire, stepFire, FireState } from '../shared/fire'
import { fighterTraits } from '../shared/fighterTraits'
import { newStruggle, Struggle, struggleStep } from '../shared/struggle'
import { brokenOf, burnLevel, tooCloseToStar } from '../shared/heat'
import { inAnArc } from './plasmaArcs'
import { boundary, Flight, newFlight, rolling, stepFlight, touchesStar } from '../shared/flight'
import { DEBUG_BOT } from '../config'
import { stickPitch } from '../shared/controls'
import { pilotCue } from '../shared/cues'
import { t } from './lang'
import { aimAssist } from '../shared/assist'
import { rangeReadout } from '../shared/range'
import { ARC_DPS, BOOST_UNLOCK, CORONA_DPS, FLARE_DMG, HIT_RANGE, ROLL_COOLDOWN, TURN_RATE } from '../shared/tuning'
import { add, cross, dist, dot, norm, scale, sub, Vec3, len } from '../shared/vec'
import { aimAt, fire } from './guns'
import { closestApproach } from '../shared/sweep'
import { nextSeq } from '../shared/seq'
import { sfx } from './audio'
import { hudState } from './hudState'
import { FrameInput, readInput } from './input'
import { bossView, runView } from './me'
import { carrierMode } from './carrier'
import { boomView, crashHere, myBoom } from './explosion'
import { send } from './net'
import { setDrawn } from './positions'
import { FighterModel, makeFighter, parkAvatar, placeCamera, placeFighter, setJets, TINTS, useCamera } from './rig'
import { jetLevels, packJets } from '../shared/jets'
import { flareAt, flares, starFx, starParts } from './starView'
import { engine, Transform } from '@dcl/sdk/ecs'
import { view } from './dark'

const DEG_PER_PX = 0.35 // playtest: "make the mouse a lot more sensitive" (was 0.12)
const C = ARENA.center

type Pilot = {
  id: number
  flight: Flight
  cam: Cam | null
  fire: FireState
  taps: Taps
  boosting: boolean
  jets: number
  seq: number
  sentAt: number
  coronaAt: number
  struggle: Struggle
  arcAt: number
  starAt: number
  crashedAt: number // when it touched the star: blown up here and now, waiting for the server to agree
  model: FighterModel
}
let p: Pilot | null = null
const models: FighterModel[] = []
export const pilotState = () => p

/** Where a fighter starts: just off the carrier at the arena's south edge, facing the star. */
export function startSpot(id: number): { pos: Vec3; yaw: number } {
  return { pos: { x: C.x + (id - 1.5) * 10, y: C.y, z: C.z - ARENA.radius + 25 }, yaw: 0 }
}

export function startPilot(id: number, at = startSpot(id)) {
  if (!models[id]) models[id] = makeFighter(id)
  parkAvatar()
  useCamera(true)
  p = {
    id, flight: newFlight(at.pos, at.yaw), cam: null, fire: newFire(), taps: newTaps(), boosting: false, jets: 0, seq: nextSeq(true),
    sentAt: 0, coronaAt: 0, arcAt: 0, struggle: newStruggle(), starAt: 0, crashedAt: 0, model: models[id]
  }
  hudState.mode = 'pilot'
}

export function stopPilot() {
  if (!p) return
  placeFighter(p.model, null)
  setDrawn(p.id, null)
  hudState.warn = ''
  hudState.burn = 0
  hudState.inArc = false
  hudState.jets = null
  hudState.turning = 0
  hudState.held = false
  hudState.glare = 0
  view.at = view.cam = view.look = null
  p = null
}

/** DEBUG_BOT: attack runs — fly at the star firing, break off near it, swing out, come round again. */
let botMode: 'in' | 'out' = 'in'
const BREAK_OFF = 115
function botInput(f: Flight): FrameInput {
  const off = sub(f.pos, C)
  const d = Math.hypot(off.x, off.y, off.z)
  if (botMode === 'in' && d < BREAK_OFF) botMode = 'out'
  if (botMode === 'out' && d > 175) botMode = 'in'
  const a = Math.atan2(off.z, off.x) + 0.9
  const goal = botMode === 'in' ? C : { x: C.x + Math.cos(a) * 185, y: C.y + 10, z: C.z + Math.sin(a) * 185 }
  const to = norm(sub(goal, f.pos))
  // steer in the ship's own frame: how far right and how far up of the nose the goal is
  const right = cross(f.up, f.fwd)
  const toStar = norm(sub(C, f.pos))
  return {
    mouseDx: 0, mouseDy: 0,
    keyYaw: Math.max(-1, Math.min(1, dot(to, right) * 3)),
    keyPitch: Math.max(-1, Math.min(1, dot(to, f.up) * 3)),
    roll: 0, strafe: 0, thrust: 1, lift: 0, boost: false, fire: false, fireHeld: dot(f.fwd, toStar) > 0.97, dodge: false,
    leftDown: false, rightDown: false, uTurn: false, leave: false
  }
}

export function setupPilot() {
  engine.addSystem((dt) => {
    if (!p || dt <= 0) return
    // everyone's watching a rift kamikaze (riftCut.ts): the ship holds where it is, the controls dead
    if (cutActive()) {
      hudState.warn = ''
      hudState.voice = { tendrilOnMe: false, tooClose: false, outOfBounds: false, inRange: false, firedOutOfRange: false }
      return
    }
    const now = Date.now()
    // gone into the star: the ship's in pieces (explosion.ts crashHere), the controls dead; watch the blast and keep
    // telling the server until it agrees and the fighter's down
    if (p.crashedAt) {
      placeFighter(p.model, null)
      hudState.jets = null
      // nothing left to warn about (playtest: "pull away" must never play after you've hit the star)
      hudState.voice = { tendrilOnMe: false, tooClose: false, outOfBounds: false, inRange: false, firedOutOfRange: false }
      hudState.warn = ''
      const v = boomView(myBoom.at ?? p.flight.pos, (now - p.crashedAt) / 1000)
      placeCamera(v.pos, v.look)
      if (now - p.starAt >= 500) {
        p.starAt = now
        send({ kind: 'hurt', amount: 0, cause: 'star' })
      }
      return
    }
    const i = DEBUG_BOT ? botInput(p.flight) : readInput(hudState.phone)
    const b = bossView()
    const held = !!b?.grabs.includes(p.id)

    // the mouse points the ship: its moves are degrees, turned into a fraction of the full turn rate for this frame
    // (pitch inverted, as asked: pull the mouse back to climb); A / D roll it, W / S and Space / Shift thrust
    const m = (DEG_PER_PX / (TURN_RATE * dt))
    // phones: a gentle pull onto the open rift when it's nearly under the crosshair and in range (shared/assist.ts)
    const rim = Transform.getOrNull(starParts.rim)
    const assist = hudState.phone && b?.open && rim && dist(p.flight.pos, C) <= HIT_RANGE
      ? aimAssist(p.flight.fwd, p.flight.up, norm(sub(rim.position, p.flight.pos)))
      : { yaw: 0, pitch: 0 }
    const yaw = Math.max(-1, Math.min(1, i.mouseDx * m + i.keyYaw + assist.yaw))
    const pitch = Math.max(-1, Math.min(1, stickPitch(pitchFromMouse(i.mouseDy, hudState.invertY), -i.keyPitch, m) + assist.pitch))
    const tap = onTaps(p.taps, now / 1000, i.leftDown, i.rightDown)
    p.taps = tap.state
    let dodge = tap.roll ?? (i.dodge ? 'right' : null)
    if (held) {
      // caught: every A, D or 1 is a struggle against the tendril, not a dodge; you see the ship jerk toward that side
      // and the tendril snap it back (shared/struggle.ts)
      if (i.leftDown || i.rightDown || i.dodge) send({ kind: 'rolled' })
      dodge = null
    }
    p.struggle = held ? struggleStep(p.struggle, i.leftDown ? -1 : i.rightDown || i.dodge ? 1 : 0, dt) : newStruggle()
    const uTurn = i.uTurn

    // the star's gravity (×3 while it inhales); a tendril holds you 30 m outside the corona instead of dropping you in
    const nearCorona = dist(p.flight.pos, C) <= ARENA.coronaR + 30 // playtest: at +10 a release dropped you into the burn
    const gravity = held && nearCorona ? 0 : b?.inhale ? 3 : 1
    const drag = held && !nearCorona ? scale(norm(sub(C, p.flight.pos)), 8) : { x: 0, y: 0, z: 0 }
    hudState.turning = Math.min(1, Math.abs(yaw) + Math.abs(pitch))
    const before = p.flight
    p.flight = stepFlight(
      before,
      { yaw, pitch, roll: held ? 0 : i.roll, thrust: i.thrust, lift: i.lift, strafe: held ? 0 : i.strafe, boost: i.boost, dodge, uTurn },
      { gravity, steer: held ? 0.2 : 1, drag, speedCap: held ? 6 : undefined, carrierGone: carrierMode() === 'gone' || carrierMode() === 'leaving', traits: fighterTraits(p.id) },
      dt
    )
    const f = p.flight
    if (rolling(f) && !rolling(before)) {
      send({ kind: 'rolled' })
      sfx('fx_roll', 0.7)
    }
    // the afterburner lights when a boost starts (not on every frame of it)
    const boosting = i.boost && !before.tank.locked && before.tank.level > 0
    if (boosting && !p.boosting) sfx('fx_boost', 0.7)
    p.boosting = boosting
    if (uTurn) sfx('fx_uturn', 0.7)
    // the corona's burn: from the edge of TOO CLOSE (0) to the corona itself (1)
    const dC = dist(f.pos, C)
    // too close: sooner, and wherever its heat reaches (shared/heat.ts); the burn's crackle follows the heat itself
    const broken = b && !b.dormant ? brokenOf(b.hp / b.maxHp) : 0
    const closing = dot(f.vel, norm(sub(C, f.pos)))
    const near = tooCloseToStar(dC, closing, broken)
    hudState.burn = burnLevel(dC, broken)

    // draw it; let the star know where it is; the chase camera follows, shaken by the star's roar
    const spin = rolling(f) ? (1 - f.rollT / 0.6) * 360 * f.rollDir : 0
    const pose = { ...f.pos, yaw: f.yaw, pitch: f.pitch, bank: f.bank + spin + p.struggle.bank } // (sent too: wingmates see you fight it)
    placeFighter(p.model, pose)
    // the thrusters fire the way you're pushing (the boost only while it really burns)
    const jets = jetLevels({ thrust: held ? 0 : i.thrust, strafe: held ? 0 : i.strafe, lift: held ? 0 : i.lift, roll: held ? 0 : i.roll, boost: boosting })
    setJets(p.model, jets, dt, held ? undefined : { yaw, pitch })
    hudState.jets = jets
    p.jets = packJets(jets)
    setDrawn(p.id, f.pos)
    // the camera follows the ship's own frame (not the dodge's spin)
    p.cam = chaseCam(p.cam, { ...f.pos, yaw: f.yaw, pitch: f.pitch, bank: f.bank, seq: 0, t: 0 }, f.speed, dt)
    const sh = starFx.shake
    const jit = (k: number) => (Math.sin(now / 23 + k) * sh) / 2
    placeCamera(add(p.cam.pos, { x: jit(1), y: jit(2), z: jit(3) }), p.cam.look, p.cam.up)
    view.at = { ...f.pos, yaw: f.yaw }
    view.cam = p.cam.pos
    view.look = p.cam.look

    if (now - p.sentAt >= 100) {
      p.sentAt = now
      p.seq = nextSeq()
      send({ kind: 'pose', pose: { ...pose, seq: p.seq, t: now, jets: p.jets } })
    }

    // flying into the star itself: you're gone (playtest: "you should just perish immediately")
    if (touchesStar(f.pos)) {
      p.starAt = now
      p.crashedAt = now
      crashHere(f.pos)
      // a kamikaze: the speed it hit at is what it does to the star (run.ts holds it to what the server saw), from just
      // before this frame: the collision has already taken away the speed into the star (playtest: "i just
      // kamikaze'd the rift and got no achievement and barely any damage"); and where it hit, for the rift
      send({ kind: 'hurt', amount: len(before.vel), cause: 'star', at: { x: f.pos.x, y: f.pos.y, z: f.pos.z } })
    }
    // what hurts it: the corona, and flares that reach it while it isn't rolling
    if (b && !b.dormant && dist(f.pos, C) < ARENA.coronaR && now - p.coronaAt >= 250) {
      p.coronaAt = now
      send({ kind: 'hurt', amount: CORONA_DPS * 0.25, cause: 'corona' })
    }
    // a plasma arc burns while you're in it (the dodge roll doesn't help: steer round it); the haze and crackle surge
    const inArcNow = !!b && !b.dormant && b.phase >= 2 && inAnArc(f.pos)
    hudState.inArc = inArcNow
    if (inArcNow) {
      hudState.burn = 1
      if (now - p.arcAt >= 250) {
        p.arcAt = now
        send({ kind: 'hurt', amount: ARC_DPS * 0.25, cause: 'arc' })
      }
    }
    const sNow = now
    for (const fl of flares)
      if (!fl.hitMe && !rolling(f) && closestApproach(before.pos, f.pos, flareAt(fl, sNow - dt * 1000), flareAt(fl, sNow)) < 3) {
        fl.hitMe = true
        send({ kind: 'hurt', amount: FLARE_DMG, cause: 'flare' })
      }

    // guns
    const shot = stepFire(p.fire, i.fire, i.fireHeld, dt, fighterTraits(p.id).fireInterval)
    p.fire = shot.state
    if (shot.shoot) {
      fire(add(f.pos, scale(f.fwd, 5)), p.cam!.pos, p.cam!.look, f.pos, Color3.create(0.3, 1, 0.9))
    }

    // the HUD
    hudState.boost = f.tank.locked ? Math.min(f.tank.level / BOOST_UNLOCK, 1) * 0.25 : f.tank.level
    hudState.rollReady = 1 - f.rollCooldown / ROLL_COOLDOWN
    hudState.speed = len(f.vel)
    hudState.held = held
    const cue = pilotCue({
      held, phone: hudState.phone,
      tendrilOnMe: !!b?.windups.some((w) => w.attack === 'tendril' && w.targetId === p!.id),
      tooClose: near,
      outOfBounds: boundary(f.pos).warn,
      riftOpen: !!b?.open,
      asleep: b?.dormant ? b.stirs : undefined,
      inRange: dist(f.pos, C) <= HIT_RANGE
    })
    hudState.voice = {
      tendrilOnMe: !!b?.windups.some((w) => w.attack === 'tendril' && w.targetId === p!.id),
      tooClose: near,
      outOfBounds: boundary(f.pos).warn,
      inRange: dist(f.pos, C) <= HIT_RANGE,
      firedOutOfRange: shot.shoot && dist(f.pos, C) > HIT_RANGE
    }
    hudState.warn = cue.key ? t(cue.key, cue.params) : ''
    hudState.warnTone = cue.tone
    const rr = rangeReadout(dist(f.pos, C))
    hudState.range = { inRange: rr.inRange, text: t(rr.key, { m: rr.m }) }
    if (p.cam) hudState.aim = aimAt(add(f.pos, scale(f.fwd, 5)), p.cam.pos, p.cam.look, f.pos)
    const rv = runView()
    if (rv) hudState.reserve = rv.reserve
  })
}
