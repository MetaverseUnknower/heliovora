// The practice flight on the splash (playtest: "a ship flying simulator that lets you get the hang of the controls"):
// your own fighter, alone, in endless space (shared/splash.ts wrapPractice), with the real flight model, camera,
// thrusters and sounds, but no gravity, nothing to hit, and nothing sent to the server. It also tells the HUD which
// keys to light (shared/keyboard.ts) and what you're doing.
import { Color3 } from '@dcl/sdk/math'
import { engine, inputSystem, InputAction } from '@dcl/sdk/ecs'
import { ARENA } from '../shared/arena'
import { chaseCam, Cam } from '../shared/camera'
import { newTaps, onTaps, Taps } from '../shared/doubleTap'
import { newFire, stepFire, FireState } from '../shared/fire'
import { Flight, newFlight, rolling, stepFlight } from '../shared/flight'
import { stickPitch } from '../shared/controls'
import { Key } from '../shared/i18n'
import { jetLevels } from '../shared/jets'
import { Action, litActions } from '../shared/keyboard'
import { wrapPractice } from '../shared/splash'
import { TURN_RATE } from '../shared/tuning'
import { add, scale } from '../shared/vec'
import { sfx } from './audio'
import { fireLocal } from './guns'
import { hudState } from './hudState'
import { readInput } from './input'
import { FighterModel, makeFighter, placeCamera, placeFighter, setJets } from './rig'

const DEG_PER_PX = 0.35 // as the pilot's
const C = ARENA.center
/** What the HUD shows: the lit keys, and the latest thing you did (an i18n key and the action it belongs to). */
export const practice = { lit: [] as Action[], doing: '' as Key | '', doingAction: '' as Action | '' }
const NAMES: Record<Action, Key> = {
  fwd: 'actThrust', back: 'actReverse', left: 'actStrafeL', right: 'actStrafeR', up: 'actUp', down: 'actDown',
  rollL: 'actRollL', rollR: 'actRollR', boost: 'actBoost', fire: 'actFire', dodge: 'actDodge', flip: 'actFlip',
  mouse: 'actAim', click: 'actFire'
}

let p: { flight: Flight; cam: Cam | null; fire: FireState; taps: Taps; model: FighterModel; boosting: boolean; held: Record<string, number>; doingAt: number } | null = null
let model: FighterModel | null = null

export function startPractice() {
  if (!model) model = makeFighter(0)
  // out in the open south of the star, facing it
  p = { flight: newFlight({ x: C.x, y: C.y, z: C.z - 260 }, 0, 15), cam: null, fire: newFire(), taps: newTaps(), model, boosting: false, held: {}, doingAt: 0 }
}
export function stopPractice() {
  if (p) placeFighter(p.model, null)
  p = null
  practice.lit = []
  practice.doing = ''
}

export function setupPractice() {
  engine.addSystem((dt) => {
    if (!p || dt <= 0) return
    const now = Date.now()
    const i = readInput(hudState.phone)
    const m = DEG_PER_PX / (TURN_RATE * dt)
    const yaw = Math.max(-1, Math.min(1, i.mouseDx * m + i.keyYaw))
    const pitch = stickPitch(i.mouseDy, -i.keyPitch, m)
    const tap = onTaps(p.taps, now / 1000, i.leftDown, i.rightDown)
    p.taps = tap.state
    const dodge = tap.roll ?? (i.dodge ? 'right' : null)
    const before = p.flight
    let f = stepFlight(before, { yaw, pitch, roll: i.roll, thrust: i.thrust, lift: i.lift, strafe: i.strafe, boost: i.boost, dodge, uTurn: i.uTurn }, { gravity: 0, steer: 1, drag: { x: 0, y: 0, z: 0 } }, dt)
    const wrapped = wrapPractice(f.pos)
    if (wrapped !== f.pos) {
      f = { ...f, pos: wrapped }
      p.cam = null // a cut, not a sweep across the arena
    }
    p.flight = f
    // sounds, as the pilot's
    if (rolling(f) && !rolling(before)) sfx('fx_roll', 0.7)
    const boosting = i.boost && !before.tank.locked && before.tank.level > 0
    if (boosting && !p.boosting) sfx('fx_boost', 0.7)
    p.boosting = boosting
    if (i.uTurn) sfx('fx_uturn', 0.7)
    // draw it, its thrusters, and the camera
    const spin = rolling(f) ? (1 - f.rollT / 0.6) * 360 * f.rollDir : 0
    placeFighter(p.model, { ...f.pos, yaw: f.yaw, pitch: f.pitch, bank: f.bank + spin })
    setJets(p.model, jetLevels({ thrust: i.thrust, strafe: i.strafe, lift: i.lift, roll: i.roll, boost: boosting }), dt)
    p.cam = chaseCam(p.cam, { ...f.pos, yaw: f.yaw, pitch: f.pitch, bank: f.bank, seq: 0, t: 0 }, f.speed, dt)
    placeCamera(p.cam.pos, p.cam.look, p.cam.up)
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
