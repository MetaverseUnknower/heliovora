import { describe, expect, it } from 'vitest'
import { LEAVE_GRACE_S, newGrace, noteEntered, noteLeft, takeDue } from '../src/shared/leaveGrace'

describe('leaving the scene has a grace period (playtest: "i got left behind by a mission again": the launch\'s park teleport read as leaving)', () => {
  it('back within the grace: nothing happens', () => {
    let g = newGrace()
    g = noteLeft(g, 'a', 0)
    g = noteEntered(g, 'a')
    const r = takeDue(g, LEAVE_GRACE_S + 1)
    expect(r.due).toEqual([])
  })
  it('gone for good: unseated once the grace is up, and only once', () => {
    let g = newGrace()
    g = noteLeft(g, 'a', 0)
    let r = takeDue(g, LEAVE_GRACE_S - 0.1)
    expect(r.due).toEqual([])
    r = takeDue(r.state, LEAVE_GRACE_S + 0.1)
    expect(r.due).toEqual(['a'])
    expect(takeDue(r.state, LEAVE_GRACE_S + 5).due).toEqual([])
  })
})
