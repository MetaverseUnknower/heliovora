// One frame of input. Desktop (playtest remap, Nov 28): six degrees of freedom. The mouse points the ship, W / S thrust
// forward and back, A / D roll it, 2 / 3 strafe left and right, Space / Shift thrust up and down, E boosts, F or click
// fires, 4 (or double-tap A / D) dodges, 1 is the U-turn (up and over, then a half roll). Shift arrives as
// IA_MODIFIER (IA_WALK is Ctrl). The copilot's turret reads the same frame.
import { engine, inputSystem, InputAction, PointerEventType, PointerLock, PrimaryPointerInfo, UiCanvasInformation } from '@dcl/sdk/ecs'
import { mouseLook } from '../shared/controls'
import { hudState } from './hudState'
import { onRightHalf } from '../shared/touch'
import { newTouchAim, stepTouchAim, touchDeg } from '../shared/touchAim'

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

/** On a phone the left joystick drives and a finger on the right half aims and fires; F (the big button) fires too,
 *  E boosts, the jump button dodges and 1 turns about. */
// the finger aiming on the right half (shared/touchAim.ts); its degrees are handed on as mouse pixels at the
// pilot's 0.35 degrees a pixel (pilot.ts, practice.ts)
const PX_DEG = 0.35
let aim = newTouchAim()

export function readInput(phone = false): FrameInput {
  const info = PrimaryPointerInfo.getOrNull(engine.RootEntity)
  const click = inputSystem.getInputCommand(InputAction.IA_POINTER, PointerEventType.PET_DOWN)
  const right = !phone || onRightHalf(info?.screenCoordinates?.x, UiCanvasInformation.getOrNull(engine.RootEntity)?.width)
  if (phone) {
    // the left joystick drives (up thrust, down reverse, sideways strafe); a finger on the right half points the
    // nose by dragging and fires while it's down (playtest: "make the left joystick drive the ship and the right
    // finger point it and fire when held or tapped"). Dragging up points the nose up (the screen's y runs up).
    const screenW = UiCanvasInformation.getOrNull(engine.RootEntity)?.width
    const r = stepTouchAim(aim, held(InputAction.IA_POINTER), info?.screenCoordinates ?? undefined, screenW)
    aim = r.state
    const finger = aim.aiming
    // the free-look drag may arrive only as the explorer's drag delta, with no finger held (playtest: "i cannot aim
    // the ship by pointing ... it's just a free drag area"); its y runs up the screen, like the mouse's
    const sd = info?.screenDelta
    const deg = touchDeg(r.deg, sd ? { x: sd.x, y: -sd.y } : undefined, screenW)
    return {
      mouseDx: deg.x / PX_DEG,
      mouseDy: -deg.y / PX_DEG,
      keyYaw: 0,
      keyPitch: 0,
      roll: 0,
      strafe: axis(InputAction.IA_RIGHT, InputAction.IA_LEFT),
      thrust: axis(InputAction.IA_FORWARD, InputAction.IA_BACKWARD),
      lift: 0,
      boost: held(InputAction.IA_PRIMARY),
      fire: (!!click && right) || down(InputAction.IA_SECONDARY),
      fireHeld: (held(InputAction.IA_POINTER) && finger) || held(InputAction.IA_SECONDARY),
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
