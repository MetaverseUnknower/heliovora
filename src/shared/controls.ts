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
export const HOLD_LEAVE_S = 1.5
export type Hold = { since: number | null; fired: boolean }
export const newHold = (): Hold => ({ since: null, fired: false })
/** Fires once when the key has been held HOLD_LEAVE_S; letting go resets it. */
export function holdStep(s: Hold, held: boolean, t: number): { state: Hold; fire: boolean } {
  if (!held) return { state: newHold(), fire: false }
  const since = s.since ?? t
  if (!s.fired && t - since >= HOLD_LEAVE_S) return { state: { since, fired: true }, fire: true }
  return { state: { since, fired: s.fired }, fire: false }
}
