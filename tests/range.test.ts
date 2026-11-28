import { describe, expect, it } from 'vitest'
import { ARENA } from '../src/shared/arena'
import { rangeReadout } from '../src/shared/range'
import { HIT_RANGE } from '../src/shared/tuning'

describe('rangeReadout (playtest: "we need like an in range/out of range indicator")', () => {
  it('in range: says so, with the distance to the star\'s surface', () => {
    const r = rangeReadout(ARENA.starR + 240)
    expect(r.inRange).toBe(true)
    expect(r.text).toBe('IN RANGE · 240 m')
  })
  it('out of range: says how much closer you need to be', () => {
    const r = rangeReadout(HIT_RANGE + 80)
    expect(r.inRange).toBe(false)
    expect(r.text).toBe('OUT OF RANGE · 80 m CLOSER')
  })
  it('the edge counts as in range, matching the server', () => {
    expect(rangeReadout(HIT_RANGE).inRange).toBe(true)
    expect(rangeReadout(HIT_RANGE + 0.5).text).toBe('OUT OF RANGE · 1 m CLOSER')
  })
  it('rounds to 10 m far out, so it doesn\'t flicker', () => {
    expect(rangeReadout(ARENA.starR + 243).text).toBe('IN RANGE · 240 m')
    expect(rangeReadout(HIT_RANGE + 147).text).toBe('OUT OF RANGE · 150 m CLOSER')
  })
})
