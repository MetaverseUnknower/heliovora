// One frame of input. Desktop (playtest remap, Nov 28): six degrees of freedom. The mouse points the ship, W / S thrust
// forward and back, A / D roll it, 2 / 3 strafe left and right, Space / Shift thrust up and down, E boosts, F or click
// fires, 4 (or double-tap A / D) dodges, 1 is the U-turn (up and over, then a half roll). Shift arrives as
// IA_MODIFIER (IA_WALK is Ctrl). The copilot's turret reads the same frame.
import { engine, inputSystem, InputAction, PointerEventType, PointerLock, PrimaryPointerInfo, UiCanvasInformation } from '@dcl/sdk/ecs'
import { mouseLook } from '../shared/controls'
import { hudState } from './hudState'
import { onRightHalf } from '../shared/touch'
import { stepPhoneStick } from '../shared/phoneStick'
import { aimPitchFromStick } from '../shared/settings'

export type FrameInput = {
  mouseDx: number // screen pixels this frame
  mouseDy: number
  keyYaw: number // a stick or keys standing in for the mouse (phone joystick), -1..1
  keyPitch: number // 1 = nose up
  roll: number // D = 1 (right), A = -1
  strafe: number // 3 = 1 (right), 1 = -1
  thrust: number // W = 1, S = -1
  lift: number // Space = 1, Shift = -1
  boost: boolean
  fire: boolean
  fireHeld: boolean
  dodge: boolean
  leftDown: boolean
  rightDown: boolean
  uTurn: boolean
  leave: boolean
}

const held = (a: InputAction) => inputSystem.isPressed(a)
const down = (a: InputAction) => inputSystem.isTriggered(a, PointerEventType.PET_DOWN)
const axis = (pos: InputAction, neg: InputAction) => (held(pos) ? 1 : 0) - (held(neg) ? 1 : 0)

/** On a phone the left joystick steers (inverted: pull back to climb) and the engines run at cruise; the big button
 *  and taps on the right half fire, E boosts, the jump button dodges and 1 turns about. */
// the phone's stick, built up while held (shared/phoneStick.ts)
let stick = { yaw: 0, pitch: 0, at: 0 }
function phoneStick() {
  const now = Date.now() / 1000
  const dt = stick.at ? Math.min(0.1, Math.max(0, now - stick.at)) : 0
  stick = {
    yaw: stepPhoneStick(stick.yaw, axis(InputAction.IA_RIGHT, InputAction.IA_LEFT), dt),
    // pushing up climbs, unless the player turned on inverted aim (shared/settings.ts)
    pitch: stepPhoneStick(stick.pitch, aimPitchFromStick(axis(InputAction.IA_FORWARD, InputAction.IA_BACKWARD), hudState.invertY), dt),
    at: now
  }
  return stick
}

export function readInput(phone = false): FrameInput {
  const info = PrimaryPointerInfo.getOrNull(engine.RootEntity)
  const click = inputSystem.getInputCommand(InputAction.IA_POINTER, PointerEventType.PET_DOWN)
  const right = !phone || onRightHalf(info?.screenCoordinates?.x, UiCanvasInformation.getOrNull(engine.RootEntity)?.width)
  if (phone) {
    // the left joystick points the nose (inverted: pull back to climb), built up while held so a tap nudges; the
    // engines run at cruise. A drag on the right never reaches a scene on the phone (playtest: "dragging doesn't turn
    // the ship either"), so the stick steers. The big button and a tap on the right half fire.
    const st = phoneStick()
    return {
      mouseDx: 0,
      mouseDy: 0,
      keyYaw: st.yaw,
      keyPitch: st.pitch,
      roll: 0,
      strafe: 0,
      thrust: 1,
      lift: 0,
      boost: held(InputAction.IA_PRIMARY),
      fire: (!!click && right) || down(InputAction.IA_SECONDARY),
      fireHeld: (held(InputAction.IA_POINTER) && right) || held(InputAction.IA_SECONDARY),
      dodge: down(InputAction.IA_JUMP),
      leftDown: false,
      rightDown: false,
      uTurn: down(InputAction.IA_ACTION_3), // 1 (playtest: "strafe is 2 and 3 and uturn is 1"; was 2)
      leave: false
    }
  }
  // the mouse steers only while the cursor is locked; the click that locks it doesn't fire (playtest)
  const locked = PointerLock.getOrNull(engine.CameraEntity)?.isPointerLocked ?? true
  hudState.cursorFree = !locked
  const look = mouseLook(info?.screenDelta?.x ?? 0, info?.screenDelta?.y ?? 0, locked)
  return {
    mouseDx: look.dx,
    mouseDy: look.dy,
    keyYaw: 0,
    keyPitch: 0,
    roll: axis(InputAction.IA_RIGHT, InputAction.IA_LEFT),
    strafe: axis(InputAction.IA_ACTION_5, InputAction.IA_ACTION_4), // 3 right, 2 left (was 3 / 1)
    thrust: axis(InputAction.IA_FORWARD, InputAction.IA_BACKWARD),
    lift: axis(InputAction.IA_JUMP, InputAction.IA_MODIFIER),
    boost: held(InputAction.IA_PRIMARY),
    fire: (!!click && locked) || down(InputAction.IA_SECONDARY),
    fireHeld: (held(InputAction.IA_POINTER) && locked) || held(InputAction.IA_SECONDARY),
    dodge: down(InputAction.IA_ACTION_6),
    leftDown: down(InputAction.IA_LEFT),
    rightDown: down(InputAction.IA_RIGHT),
    uTurn: down(InputAction.IA_ACTION_3), // 1 (playtest: "strafe is 2 and 3 and uturn is 1"; was 2)
    leave: false
  }
}
