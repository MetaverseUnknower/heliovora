import { describe, expect, it } from 'vitest'
import { mouseLook, stickPitch } from '../src/shared/controls'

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

describe('mouseLook (playtest: "your ship does not move around when you don\'t have your cursor locked")', () => {
  it('passes the mouse through while the cursor is locked', () => {
    expect(mouseLook(12, -5, true)).toEqual({ dx: 12, dy: -5 })
  })
  it('ignores it while the cursor is free: moving it over the window, to the chat or another app, steers nothing', () => {
    expect(mouseLook(12, -5, false)).toEqual({ dx: 0, dy: 0 })
  })
})
