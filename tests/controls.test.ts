import { describe, expect, it } from 'vitest'
import { HOLD_LEAVE_S, holdProgress, holdStep, mouseLook, newHold, stickPitch } from '../src/shared/controls'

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

describe('holdToLeave (playtest: "i cannot seem to get out of the camera once i go in")', () => {
  const run = (frames: [number, boolean][]) => {
    let s = newHold()
    const fired: number[] = []
    for (const [t, held] of frames) {
      const r = holdStep(s, held, t)
      s = r.state
      if (r.fire) fired.push(t)
    }
    return fired
  }
  it('fires once after Ctrl is held for HOLD_LEAVE_S', () => {
    expect(run([[-0.5, false], [0, true], [HOLD_LEAVE_S - 0.1, true], [HOLD_LEAVE_S + 0.05, true], [HOLD_LEAVE_S + 1, true]])).toEqual([HOLD_LEAVE_S + 0.05])
  })
  it('a tap, or a hold let go too soon, does nothing', () => {
    expect(run([[0, true], [0.3, false], [0.5, true], [0.5 + HOLD_LEAVE_S - 0.2, true], [2.5, false]])).toEqual([])
  })
})

describe('holdToLeave only counts a hold that starts while you fly (playtest: "got left behind by a mission yet again": the server log said "leave: held Ctrl" 2 s after launch)', () => {
  it('a key already down when you boarded never fires, however long it reads as held', () => {
    let s = newHold()
    let fired = false
    for (let t = 0; t < 10; t += 0.1) {
      const r = holdStep(s, true, t)
      s = r.state
      fired ||= r.fire
    }
    expect(fired).toBe(false)
  })
  it('let go, then held: that fires', () => {
    let s = newHold()
    s = holdStep(s, true, 0).state
    s = holdStep(s, false, 0.5).state
    let fired = false
    for (let t = 1; t < 1 + HOLD_LEAVE_S + 1; t += 0.1) {
      const r = holdStep(s, true, t)
      s = r.state
      fired ||= r.fire
    }
    expect(fired).toBe(true)
  })
})

describe('holdProgress (playtest: a run left by "held Ctrl" at the very end of a fight)', () => {
  it('rises from 0 to 1 over the hold, 0 when let go or not yet armed', () => {
    let s = newHold()
    expect(holdProgress(s, 0)).toBe(0)
    s = holdStep(s, false, 0).state
    s = holdStep(s, true, 1).state
    expect(holdProgress(s, 1 + HOLD_LEAVE_S / 2)).toBeCloseTo(0.5)
    expect(holdProgress(holdStep(s, false, 2).state, 2)).toBe(0)
  })
  it('takes long enough that a slip of the hand never does it', () => {
    expect(HOLD_LEAVE_S).toBeGreaterThanOrEqual(2.5)
  })
})
