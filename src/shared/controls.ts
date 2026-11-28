// The flight stick (pure). Pitch is inverted, like a plane's yoke: pull back (S, or the mouse toward you) to climb.
/** Pitch input in [-1, 1]: mouseDy is screen pixels (down positive), keyUp is W = 1 / S = -1, m turns pixels into stick. */
export function stickPitch(mouseDy: number, keyUp: number, m: number): number {
  return Math.max(-1, Math.min(1, mouseDy * m - keyUp))
}
