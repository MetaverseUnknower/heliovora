import { describe, expect, it } from 'vitest'
import { createClock } from '../src/shared/clock'

describe('the server clock estimate', () => {
  it('keeps the largest offset seen recently, so jitter and a slow frame don’t pull it back', () => {
    const c = createClock()
    c.sample(10_000, 9_000) // server 10 000 when our clock read 9 000: offset 1000
    c.sample(11_000, 10_040) // a late sample: offset 960
    expect(c.offset()).toBe(1000)
  })
  it('follows a real change once the old samples age out', () => {
    const c = createClock(5_000)
    c.sample(10_000, 9_000)
    c.sample(20_000, 18_000) // offset 2000, the old one is 9 s old
    expect(c.offset()).toBe(2000)
  })
})
