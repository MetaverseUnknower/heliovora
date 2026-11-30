// Aiming with a finger on phones (playtest: "make the left joystick drive the ship and the right finger point it and
// fire when held or tapped"): a finger held on the right half of the screen drags the nose, TOUCH_DEG_PER_WIDTH
// degrees for a drag across the whole width. Measured from where the finger is, frame to frame, so touching down never
// jumps the aim; a touch that starts on the left half is the joystick's and never aims.
import { onRightHalf } from './touch'

export const TOUCH_DEG_PER_WIDTH = 160

export type TouchAim = { last?: { x: number; y: number }; aiming: boolean }
export const newTouchAim = (): TouchAim => ({ aiming: false })

/** deg: how far the finger moved this frame, in degrees (x right, y down the screen). */
export function stepTouchAim(s: TouchAim, held: boolean, at: { x: number; y: number } | undefined, screenW: number | undefined) {
  const none = { x: 0, y: 0 }
  if (!held || !at || !screenW) return { state: newTouchAim(), deg: none }
  const aiming = s.last ? s.aiming : onRightHalf(at.x, screenW)
  const deg = s.last && aiming ? { x: ((at.x - s.last.x) / screenW) * TOUCH_DEG_PER_WIDTH, y: ((at.y - s.last.y) / screenW) * TOUCH_DEG_PER_WIDTH } : none
  return { state: { last: { x: at.x, y: at.y }, aiming }, deg }
}

/** This frame's aim in degrees: the tracked finger's, or, when no finger is tracked, the explorer's drag delta
 *  (PrimaryPointerInfo.screenDelta), which may be all a phone's free-look drag sends a scene. Never both. */
export function touchDeg(fromFinger: { x: number; y: number }, screenDelta: { x: number; y: number } | undefined, screenW: number | undefined) {
  if (fromFinger.x || fromFinger.y) return fromFinger
  if (!screenDelta || !screenW) return { x: 0, y: 0 }
  return { x: (screenDelta.x / screenW) * TOUCH_DEG_PER_WIDTH, y: (screenDelta.y / screenW) * TOUCH_DEG_PER_WIDTH }
}
