import { describe, expect, it } from 'vitest'
import { createClock } from '../src/shared/clock'

describe('the server clock estimate', () => {
  it('follows the newest sample: the explorer’s scene clock drifts against the server’s (seen 7–30 s), so old samples mislead', () => {
    const c = createClock()
    c.sample(10_000, 9_000) // offset 1000
    c.sample(10_400, 9_900) // a second later, and smaller: offset 500
    expect(c.offset()).toBe(500)
  })
  it('is 0 before any sample', () => {
    expect(createClock().offset()).toBe(0)
  })
})
