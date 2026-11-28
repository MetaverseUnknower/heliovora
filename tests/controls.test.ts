import { describe, expect, it } from 'vitest'
import { stickPitch } from '../src/shared/controls'

describe('stickPitch (flight controls are inverted: pull back to climb)', () => {
  it('climbs on S and dives on W', () => {
    expect(stickPitch(0, -1, 0.01)).toBe(1) // S (keyUp -1): nose up
    expect(stickPitch(0, 1, 0.01)).toBe(-1) // W: nose down
  })
  it('climbs when the mouse moves toward you (down the screen) and dives when it moves away', () => {
    expect(stickPitch(20, 0, 0.01)).toBeCloseTo(0.2) // mouse down the screen (dy > 0): nose up
    expect(stickPitch(-20, 0, 0.01)).toBeCloseTo(-0.2)
  })
  it('is clamped to a full stick', () => {
    expect(stickPitch(1000, -1, 0.01)).toBe(1)
    expect(stickPitch(-1000, 1, 0.01)).toBe(-1)
  })
})
