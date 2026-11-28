import { describe, it, expect } from 'vitest'
import { newFire, stepFire } from '../src/shared/fire'
import { FIRE_INTERVAL } from '../src/shared/tuning'

const shots = (seconds: number, held: boolean, dt = 1 / 60) => {
  let s = newFire(), n = 0, first = true
  for (let t = 0; t < seconds - 1e-9; t += dt) { const r = stepFire(s, first, held, dt); s = r.state; if (r.shoot) n++; first = false }
  return n
}

describe('fire', () => {
  it('a tap fires once', () => { expect(shots(1, false)).toBe(1) })
  it('holding fires every FIRE_INTERVAL', () => {
    expect(shots(1, true)).toBe(Math.floor(1 / FIRE_INTERVAL) + 1)
  })
  it('a fresh press mid-cooldown fires at once', () => {
    let s = stepFire(newFire(), true, true, 1 / 60).state
    const r = stepFire(s, true, false, 1 / 60)
    expect(r.shoot).toBe(true)
  })
  it('a long frame never fires a burst of catch-up shots', () => {
    let s = newFire()
    s = stepFire(s, true, true, 1 / 60).state
    const r = stepFire(s, false, true, 0.5)
    expect(r.shoot).toBe(true)
    expect(stepFire(r.state, false, true, 1 / 60).shoot).toBe(false)
  })
})
