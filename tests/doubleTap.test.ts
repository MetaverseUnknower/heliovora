import { describe, it, expect } from 'vitest'
import { newTaps, onTaps, DOUBLE_TAP_S } from '../src/shared/doubleTap'

describe('double-tap A/D', () => {
  it('two right taps within the window roll right', () => {
    let r = onTaps(newTaps(), 10, false, true)
    expect(r.roll).toBeNull()
    r = onTaps(r.state, 10 + DOUBLE_TAP_S - 0.01, false, true)
    expect(r.roll).toBe('right')
  })
  it('two left taps roll left', () => {
    const r = onTaps(onTaps(newTaps(), 5, true, false).state, 5.2, true, false)
    expect(r.roll).toBe('left')
  })
  it('taps too far apart do not roll', () => {
    const r = onTaps(onTaps(newTaps(), 5, true, false).state, 5 + DOUBLE_TAP_S + 0.01, true, false)
    expect(r.roll).toBeNull()
  })
  it('left then right is not a double tap', () => {
    const r = onTaps(onTaps(newTaps(), 5, true, false).state, 5.1, false, true)
    expect(r.roll).toBeNull()
  })
  it('a triple tap rolls once, not twice', () => {
    let r = onTaps(newTaps(), 1, true, false)
    r = onTaps(r.state, 1.1, true, false)
    expect(r.roll).toBe('left')
    r = onTaps(r.state, 1.2, true, false)
    expect(r.roll).toBeNull()
  })
})
