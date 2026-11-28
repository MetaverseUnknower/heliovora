import { describe, expect, it } from 'vitest'
import { nextSeq } from '../src/shared/seq'

describe('pose sequence numbers (Critical 1)', () => {
  it('only ever go up, across stops and relaunches, and jump on a relaunch', () => {
    const a = nextSeq()
    const b = nextSeq()
    const c = nextSeq(true) // a relaunch
    expect(b).toBeGreaterThan(a)
    expect(c).toBeGreaterThanOrEqual(b + 1000)
    expect(nextSeq()).toBeGreaterThan(c)
  })
})
