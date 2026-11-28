import { describe, expect, it } from 'vitest'
import { onRightHalf } from '../src/shared/touch'

describe('phone taps', () => {
  it('fire only from the right half of the screen (the left belongs to Decentraland’s joystick)', () => {
    expect(onRightHalf(900, 1000)).toBe(true)
    expect(onRightHalf(100, 1000)).toBe(false)
    expect(onRightHalf(500, 1000)).toBe(true)
  })
  it('count as the right half when the position or size is unknown, so a tap is never lost', () => {
    expect(onRightHalf(undefined, 1000)).toBe(true)
    expect(onRightHalf(100, undefined)).toBe(true)
    expect(onRightHalf(NaN, 1000)).toBe(true)
  })
})
