import { describe, expect, it } from 'vitest'
import { newStruggle, struggleStep } from '../src/shared/struggle'

describe('struggling against a tendril shows (playtest: "it should show you trying to spin in either direction, but not being able to. so sort of a nudge to one direction and back")', () => {
  const run = (kicks: [number, -1 | 1][], seconds: number) => {
    let s = newStruggle()
    const banks: number[] = []
    for (let k = 0; k < seconds * 60; k++) {
      const t = k / 60
      const kick = kicks.find(([at]) => Math.abs(at - t) < 1 / 120)?.[1] ?? 0
      s = struggleStep(s, kick, 1 / 60)
      banks.push(s.bank)
    }
    return banks
  }
  it('a press throws the ship toward that side, 20-40 degrees, and it snaps back', () => {
    const b = run([[0.1, 1]], 1.2)
    const peak = Math.max(...b)
    expect(peak).toBeGreaterThan(20)
    expect(peak).toBeLessThan(40)
    expect(Math.abs(b[b.length - 1])).toBeLessThan(3)
  })
  it('the other key, the other way', () => {
    expect(Math.min(...run([[0.1, -1]], 1))).toBeLessThan(-20)
  })
  it('mashing never spins it round: it stays within a jerk of level', () => {
    const kicks: [number, -1 | 1][] = []
    for (let t = 0.1; t < 3; t += 0.12) kicks.push([Math.round(t * 60) / 60, kicks.length % 2 ? -1 : 1])
    for (const x of run(kicks, 3.2)) expect(Math.abs(x)).toBeLessThan(55)
  })
})
