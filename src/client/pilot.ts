// The pilot: reads the stick, flies the fighter (free flight, the star's pull, a tendril's grip), drives the chase
// camera, fires, judges its own flare and corona hits, and reports its pose ten times a second.
import { Color3 } from '@dcl/sdk/math'
import { ARENA } from '../shared/arena'
import { chaseCam, Cam } from '../shared/camera'
import { newTaps, onTaps, Taps } from '../shared/doubleTap'
import { newFire, stepFire, FireState } from '../shared/fire'
import { boundary, Flight, forward, newFlight, pullAt, rolling, stepFlight, turnTo } from '../shared/flight'
import { DEBUG_BOT } from '../config'
import { stickPitch } from '../shared/controls'
import { pilotCue } from '../shared/cues'
import { BOOST_UNLOCK, CORONA_DPS, FLARE_DMG, HIT_RANGE, ROLL_COOLDOWN, TURN_RATE } from '../shared/tuning'
import { add, dist, norm, scale, sub, Vec3 } from '../shared/vec'
import { aimAt, fire } from './guns'
import { closestApproach } from '../shared/sweep'
import { nextSeq } from '../shared/seq'
import { sfx } from './audio'
import { hudState } from './hudState'
import { readInput } from './input'
import { bossView, runView } from './me'
import { send } from './net'
import { setDrawn } from './positions'
import { FighterModel, makeFighter, parkAvatar, placeCamera, placeFighter, TINTS, useCamera } from './rig'
import { flareAt, flares, starFx } from './starView'
import { engine } from '@dcl/sdk/ecs'
import { view } from './dark'

const DEG_PER_PX = 0.12
const C = ARENA.center

type Pilot = {
  id: number
  flight: Flight
  cam: Cam | null
  fire: FireState
  taps: Taps
  brakeTap: number
  boosting: boolean
  seq: number
  sentAt: number
  coronaAt: number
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
  if (!models[id]) models[id] = makeFighter(TINTS[id])
  parkAvatar()
  useCamera(true)
  p = {
    id, flight: newFlight(at.pos, at.yaw), cam: null, fire: newFire(), taps: newTaps(), brakeTap: -1, boosting: false, seq: nextSeq(true),
    sentAt: 0, coronaAt: 0, model: models[id]
  }
  hudState.mode = 'pilot'
}

export function stopPilot() {
  if (!p) return
  placeFighter(p.model, null)
  setDrawn(p.id, null)
  hudState.warn = ''
  hudState.burn = 0
  hudState.held = false
  hudState.glare = 0
  view.at = view.cam = view.look = null
  p = null
}

/** DEBUG_BOT: attack runs — fly at the star firing, break off at 75 m, swing out to 140 m, come round again. */
let botMode: 'in' | 'out' = 'in'
const BREAK_OFF = 115
function botInput(f: Flight) {
  const off = sub(f.pos, C)
  const d = Math.hypot(off.x, off.y, off.z)
  if (botMode === 'in' && d < BREAK_OFF) botMode = 'out'
  if (botMode === 'out' && d > 175) botMode = 'in'
  const a = Math.atan2(off.z, off.x) + 0.9
  const goal = botMode === 'in' ? C : { x: C.x + Math.cos(a) * 185, y: C.y + 10, z: C.z + Math.sin(a) * 185 }
  const to = sub(goal, f.pos)
  const wantYaw = (Math.atan2(to.x, to.z) * 180) / Math.PI
  const wantPitch = (Math.atan2(to.y, Math.hypot(to.x, to.z)) * 180) / Math.PI
  const fw = forward(f.yaw, f.pitch)
  const toStar = norm(sub(C, f.pos))
  const facing = fw.x * toStar.x + fw.y * toStar.y + fw.z * toStar.z > 0.97
  return {
    mouseDx: 0, mouseDy: 0,
    keyX: Math.max(-1, Math.min(1, turnTo(f.yaw, wantYaw) / 25)),
    keyUp: -Math.max(-1, Math.min(1, (wantPitch - f.pitch) / 15)), // inverted stick: negative climbs
    boost: false, brake: false, fire: false, fireHeld: facing, roll: false, leftDown: false, rightDown: false, brakeDown: false, uTurn: false, leave: false
  }
}

export function setupPilot() {
  engine.addSystem((dt) => {
    if (!p || dt <= 0) return
    const now = Date.now()
    const i = DEBUG_BOT ? botInput(p.flight) : readInput(hudState.phone)
    const b = bossView()
    const held = !!b?.grabs.includes(p.id)

    // the stick: mouse moves are degrees, turned into a fraction of the full turn rate for this frame
    const m = (DEG_PER_PX / (TURN_RATE * dt))
    const turnX = Math.max(-1, Math.min(1, i.mouseDx * m + i.keyX))
    const turnY = stickPitch(i.mouseDy, i.keyUp, m) // inverted: pull back to climb
    const tap = onTaps(p.taps, now / 1000, i.leftDown, i.rightDown)
    p.taps = tap.state
    let roll = tap.roll ?? (i.roll ? 'right' : null)
    if (held) {
      // caught: every A, D or 1 is a struggle against the tendril, not a roll
      if (i.leftDown || i.rightDown || i.roll) send({ kind: 'rolled' })
      roll = null
    }
    let uTurn = i.uTurn
    if (i.brakeDown && !uTurn) {
      uTurn = now - p.brakeTap < 300
      p.brakeTap = uTurn ? -1 : now
    }

    const pull = held && dist(p.flight.pos, C) <= ARENA.coronaR + 10 ? { x: 0, y: 0, z: 0 } : pullAt(p.flight.pos, !!b?.inhale)
    // a tendril drags you in, but holds you just outside the corona: it hurts, it doesn't burn you up outright
    const draggable = dist(p.flight.pos, C) > ARENA.coronaR + 10
    const drag = held && draggable ? scale(norm(sub(C, p.flight.pos)), 8) : { x: 0, y: 0, z: 0 }
    const before = p.flight
    p.flight = stepFlight(before, { turnX, turnY, boost: i.boost, brake: i.brake && !uTurn, roll, uTurn }, { pull, steer: held ? 0.2 : 1, drag, speedCap: held ? 6 : undefined }, dt)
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
    hudState.burn = Math.max(0, Math.min(1, (ARENA.coronaR * 1.4 - dC) / (ARENA.coronaR * 0.4)))

    // draw it; let the star know where it is; the chase camera follows, shaken by the star's roar
    const spin = rolling(f) ? (1 - f.rollT / 0.6) * 360 * f.rollDir : 0
    const pose = { ...f.pos, yaw: f.yaw, pitch: f.pitch, bank: f.bank + spin }
    placeFighter(p.model, pose)
    setDrawn(p.id, f.pos)
    p.cam = chaseCam(p.cam, { ...pose, seq: 0, t: 0 }, f.speed, dt)
    const sh = starFx.shake
    const jit = (k: number) => (Math.sin(now / 23 + k) * sh) / 2
    placeCamera(add(p.cam.pos, { x: jit(1), y: jit(2), z: jit(3) }), p.cam.look)
    view.at = { ...f.pos, yaw: f.yaw }
    view.cam = p.cam.pos
    view.look = p.cam.look

    if (now - p.sentAt >= 100) {
      p.sentAt = now
      p.seq = nextSeq()
      send({ kind: 'pose', pose: { ...pose, seq: p.seq, t: now } })
    }

    // what hurts it: the corona, and flares that reach it while it isn't rolling
    if (b && !b.dormant && dist(f.pos, C) < ARENA.coronaR && now - p.coronaAt >= 250) {
      p.coronaAt = now
      send({ kind: 'hurt', amount: CORONA_DPS * 0.25, cause: 'corona' })
    }
    const sNow = now
    for (const fl of flares)
      if (!fl.hitMe && !rolling(f) && closestApproach(before.pos, f.pos, flareAt(fl, sNow - dt * 1000), flareAt(fl, sNow)) < 3) {
        fl.hitMe = true
        send({ kind: 'hurt', amount: FLARE_DMG, cause: 'flare' })
      }

    // guns
    const shot = stepFire(p.fire, i.fire, i.fireHeld, dt)
    p.fire = shot.state
    if (shot.shoot) {
      const fw = forward(f.yaw, f.pitch)
      fire(add(f.pos, scale(fw, 5)), p.cam!.pos, p.cam!.look, f.pos, Color3.create(0.3, 1, 0.9))
    }

    // the HUD
    hudState.boost = f.tank.locked ? Math.min(f.tank.level / BOOST_UNLOCK, 1) * 0.25 : f.tank.level
    hudState.rollReady = 1 - f.rollCooldown / ROLL_COOLDOWN
    hudState.held = held
    const cue = pilotCue({
      held, phone: hudState.phone,
      tendrilOnMe: !!b?.windups.some((w) => w.attack === 'tendril' && w.targetId === p!.id),
      tooClose: dist(f.pos, C) < ARENA.coronaR * 1.4,
      outOfBounds: boundary(f.pos).warn,
      riftOpen: !!b?.open,
      inRange: dist(f.pos, C) <= HIT_RANGE
    })
    hudState.warn = cue.text
    hudState.warnTone = cue.tone
    if (p.cam) hudState.aim = aimAt(add(f.pos, scale(forward(f.yaw, f.pitch), 5)), p.cam.pos, p.cam.look, f.pos)
    const rv = runView()
    if (rv) hudState.reserve = rv.reserve
  })
}
