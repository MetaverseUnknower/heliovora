// The flight stick (pure). Pitch is inverted, like a plane's yoke: pull back (S, or the mouse toward you) to climb.
/** Pitch input in [-1, 1]: mouseDy is screen pixels (down positive), keyUp is W = 1 / S = -1, m turns pixels into stick. */
export function stickPitch(mouseDy: number, keyUp: number, m: number): number {
  return Math.max(-1, Math.min(1, mouseDy * m - keyUp))
}

/** The mouse only steers while the cursor is locked (playtest: with it free, moving it over the window, to the chat or
 *  to another app turned the ship). */
export function mouseLook(dx: number, dy: number, locked: boolean): { dx: number; dy: number } {
  return locked ? { dx, dy } : { dx: 0, dy: 0 }
}

/** Hold Ctrl this long to leave your fighter and go back to the carrier (playtest: once aboard there was no way out). */
export const HOLD_LEAVE_S = 2.5 // long, with a countdown shown from 0.5 s (playtest: a fight left at its very end)
export type Hold = { since: number | null; fired: boolean; armed: boolean }
/** Not armed until the key's been seen up: a key that reads as down from the start (Ctrl, the explorer's walk key, read
 *  as held while the avatar was parked: the server logged 'leave: held Ctrl' 2 s after launch) never counts. */
export const newHold = (): Hold => ({ since: null, fired: false, armed: false })
/** Fires once when the key has been held HOLD_LEAVE_S, counting only a hold that began after it was let go. */
export function holdStep(s: Hold, held: boolean, t: number): { state: Hold; fire: boolean } {
  if (!held) return { state: { since: null, fired: false, armed: true }, fire: false }
  if (!s.armed) return { state: s, fire: false }
  const since = s.since ?? t
  if (!s.fired && t - since >= HOLD_LEAVE_S) return { state: { since, fired: true, armed: true }, fire: true }
  return { state: { since, fired: s.fired, armed: true }, fire: false }
}
/** How far through the hold you are, 0..1 (0 if not holding, or not yet armed): the HUD's countdown. */
export const holdProgress = (s: Hold, t: number) => (s.armed && s.since !== null && !s.fired ? Math.min(1, (t - s.since) / HOLD_LEAVE_S) : 0)
