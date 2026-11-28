// One frame of input (adapted from Pod Squadron): mouse movement, A/D turn, W/S climb and dive, E boost, F brake,
// fire (F, click or Space), Shift brake, roll (double-tap A or D, or 1), U-turn (double-tap Shift).
import { engine, inputSystem, InputAction, PointerEventType, PrimaryPointerInfo } from '@dcl/sdk/ecs'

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
  leave: boolean
}

const held = (a: InputAction) => inputSystem.isPressed(a)
const down = (a: InputAction) => inputSystem.isTriggered(a, PointerEventType.PET_DOWN)

export function readInput(): FrameInput {
  const info = PrimaryPointerInfo.getOrNull(engine.RootEntity)
  const click = inputSystem.getInputCommand(InputAction.IA_POINTER, PointerEventType.PET_DOWN)
  return {
    mouseDx: info?.screenDelta?.x ?? 0,
    mouseDy: info?.screenDelta?.y ?? 0,
    keyX: (held(InputAction.IA_RIGHT) ? 1 : 0) - (held(InputAction.IA_LEFT) ? 1 : 0),
    keyUp: (held(InputAction.IA_FORWARD) ? 1 : 0) - (held(InputAction.IA_BACKWARD) ? 1 : 0),
    boost: held(InputAction.IA_PRIMARY),
    brake: held(InputAction.IA_WALK),
    fire: !!click || down(InputAction.IA_JUMP) || down(InputAction.IA_SECONDARY),
    fireHeld: held(InputAction.IA_POINTER) || held(InputAction.IA_JUMP) || held(InputAction.IA_SECONDARY),
    roll: down(InputAction.IA_ACTION_3),
    leftDown: down(InputAction.IA_LEFT),
    rightDown: down(InputAction.IA_RIGHT),
    brakeDown: down(InputAction.IA_WALK),
    leave: down(InputAction.IA_ACTION_6)
  }
}
