// One frame of input (adapted from Pod Squadron): mouse movement, A/D turn, W/S climb and dive, E boost, F brake,
// fire (F, click or Space), Shift brake, roll (double-tap A or D, or 1), U-turn (double-tap Shift, or 2). Shift arrives as IA_MODIFIER; IA_WALK is Ctrl.
import { engine, inputSystem, InputAction, PointerEventType, PrimaryPointerInfo, UiCanvasInformation } from '@dcl/sdk/ecs'
import { onRightHalf } from '../shared/touch'

export type FrameInput = {
  mouseDx: number
  mouseDy: number
  keyX: number
  keyUp: number
  boost: boolean
  brake: boolean
  fire: boolean
  fireHeld: boolean
  roll: boolean
  leftDown: boolean
  rightDown: boolean
  brakeDown: boolean
  uTurn: boolean
  leave: boolean
}

const held = (a: InputAction) => inputSystem.isPressed(a)
const down = (a: InputAction) => inputSystem.isTriggered(a, PointerEventType.PET_DOWN)

/** On a phone Decentraland's left joystick steers (screen drags are ignored), taps on the right half of the screen and
 *  F fire, E boosts, and the jump button rolls. There's no brake or U-turn on a phone. */
export function readInput(phone = false): FrameInput {
  const info = PrimaryPointerInfo.getOrNull(engine.RootEntity)
  const click = inputSystem.getInputCommand(InputAction.IA_POINTER, PointerEventType.PET_DOWN)
  const right = !phone || onRightHalf(info?.screenCoordinates?.x, UiCanvasInformation.getOrNull(engine.RootEntity)?.width)
  if (phone)
    return {
      mouseDx: 0,
      mouseDy: 0,
      keyX: (held(InputAction.IA_RIGHT) ? 1 : 0) - (held(InputAction.IA_LEFT) ? 1 : 0),
      keyUp: (held(InputAction.IA_FORWARD) ? 1 : 0) - (held(InputAction.IA_BACKWARD) ? 1 : 0),
      boost: held(InputAction.IA_PRIMARY),
      brake: false,
      fire: (!!click && right) || down(InputAction.IA_SECONDARY),
      fireHeld: (held(InputAction.IA_POINTER) && right) || held(InputAction.IA_SECONDARY),
      roll: down(InputAction.IA_JUMP),
      leftDown: false,
      rightDown: false,
      brakeDown: false,
      uTurn: false,
      leave: false
    }
  return {
    mouseDx: info?.screenDelta?.x ?? 0,
    mouseDy: info?.screenDelta?.y ?? 0,
    keyX: (held(InputAction.IA_RIGHT) ? 1 : 0) - (held(InputAction.IA_LEFT) ? 1 : 0),
    keyUp: (held(InputAction.IA_FORWARD) ? 1 : 0) - (held(InputAction.IA_BACKWARD) ? 1 : 0),
    boost: held(InputAction.IA_PRIMARY),
    // Shift is IA_MODIFIER in the desktop explorer (IA_WALK is Ctrl: playtest, "braking does not seem to work")
    brake: held(InputAction.IA_MODIFIER),
    fire: !!click || down(InputAction.IA_JUMP) || down(InputAction.IA_SECONDARY),
    fireHeld: held(InputAction.IA_POINTER) || held(InputAction.IA_JUMP) || held(InputAction.IA_SECONDARY),
    roll: down(InputAction.IA_ACTION_3),
    leftDown: down(InputAction.IA_LEFT),
    rightDown: down(InputAction.IA_RIGHT),
    brakeDown: down(InputAction.IA_MODIFIER),
    uTurn: down(InputAction.IA_ACTION_4),
    leave: down(InputAction.IA_ACTION_6)
  }
}
