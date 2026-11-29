import { describe, expect, it } from 'vitest'
import { newTouchAim, stepTouchAim, TOUCH_DEG_PER_WIDTH } from '../src/shared/touchAim'

// phones (playtest: "make the left joystick drive the ship and the right finger point it and fire when held or tapped"):
// a finger held on the right half drags the nose, in degrees per screen width
const W = 1000
const at = (x: number, y: number) => ({ x, y })
describe('touch aim', () => {
  it('a drag turns by its share of the screen width', () => {
    let s = newTouchAim()
    let r = stepTouchAim(s, true, at(700, 500), W)
    expect(r.deg).toEqual({ x: 0, y: 0 }) // touching down doesn't jump
    r = stepTouchAim(r.state, true, at(800, 450), W)
    expect(r.deg.x).toBeCloseTo(0.1 * TOUCH_DEG_PER_WIDTH)
    expect(r.deg.y).toBeCloseTo(-0.05 * TOUCH_DEG_PER_WIDTH)
  })
  it('lifting the finger and touching elsewhere starts afresh', () => {
    let r = stepTouchAim(newTouchAim(), true, at(700, 500), W)
    r = stepTouchAim(r.state, false, undefined, W)
    r = stepTouchAim(r.state, true, at(900, 100), W)
    expect(r.deg).toEqual({ x: 0, y: 0 })
  })
  it('a finger on the left half (the joystick) never aims', () => {
    let r = stepTouchAim(newTouchAim(), true, at(100, 500), W)
    r = stepTouchAim(r.state, true, at(300, 400), W)
    expect(r.deg).toEqual({ x: 0, y: 0 })
  })
  it('no screen size yet: no aim', () => {
    const r = stepTouchAim(newTouchAim(), true, at(700, 500), undefined)
    expect(r.deg).toEqual({ x: 0, y: 0 })
  })
})
