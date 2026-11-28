// Star Fox-style barrel roll: double-tap A (left) or D (right) within DOUBLE_TAP_S. A triple tap rolls once.
export const DOUBLE_TAP_S = 0.3

export interface Taps { lastLeft: number; lastRight: number }

export const newTaps = (): Taps => ({ lastLeft: -Infinity, lastRight: -Infinity })

/** `now` in seconds; leftDown/rightDown are this frame's key-down edges for A and D. */
export function onTaps(s: Taps, now: number, leftDown: boolean, rightDown: boolean): { state: Taps; roll: 'left' | 'right' | null } {
  if (leftDown) {
    if (now - s.lastLeft <= DOUBLE_TAP_S) return { state: { lastLeft: -Infinity, lastRight: -Infinity }, roll: 'left' }
    return { state: { lastLeft: now, lastRight: -Infinity }, roll: null }
  }
  if (rightDown) {
    if (now - s.lastRight <= DOUBLE_TAP_S) return { state: { lastLeft: -Infinity, lastRight: -Infinity }, roll: 'right' }
    return { state: { lastLeft: -Infinity, lastRight: now }, roll: null }
  }
  return { state: s, roll: null }
}
