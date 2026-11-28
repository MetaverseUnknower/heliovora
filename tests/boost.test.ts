import { describe, it, expect } from 'vitest'
import { newTank, stepTank, thrustMode } from '../src/shared/boost'
import { BOOST_TANK, BOOST_DELAY, BOOST_REFILL_S, BOOST_UNLOCK } from '../src/shared/tuning'

const run = (t: ReturnType<typeof newTank>, want: boolean, s: number) => {
  let r = { tank: t, boosting: false }
  for (let x = 0; x < s; x += 1 / 60) r = stepTank(r.tank, want, 1 / 60)
  return r
}

describe('boost tank', () => {
  it('starts full and boosts while held, draining one tank-second per second', () => {
    const r = run(newTank(), true, 1)
    expect(r.boosting).toBe(true)
    expect(r.tank.level).toBeCloseTo((BOOST_TANK - 1) / BOOST_TANK, 1)
  })
  it('runs dry after a full tank and stops boosting', () => {
    const r = run(newTank(), true, BOOST_TANK + 0.2)
    expect(r.boosting).toBe(false)
    expect(r.tank.level).toBe(0)
    expect(r.tank.locked).toBe(true)
  })
  it('waits before refilling, then refills fully in BOOST_REFILL_S', () => {
    let r = run(newTank(), true, BOOST_TANK + 0.1)
    r = run(r.tank, false, BOOST_DELAY * 0.9)
    expect(r.tank.level).toBe(0)
    r = run(r.tank, false, BOOST_DELAY * 0.2 + BOOST_REFILL_S)
    expect(r.tank.level).toBe(1)
  })
  it('stays locked until the tank is back to the unlock level', () => {
    let r = run(newTank(), true, BOOST_TANK + 0.1)
    r = run(r.tank, false, BOOST_DELAY + BOOST_REFILL_S * BOOST_UNLOCK * 0.5)
    expect(stepTank(r.tank, true, 1 / 60).boosting).toBe(false)
    r = run(r.tank, false, BOOST_REFILL_S * BOOST_UNLOCK)
    expect(stepTank(r.tank, true, 1 / 60).boosting).toBe(true)
  })
})

describe('thrust mode', () => {
  it('boost, brake or cruise; brake wins over cruise, boost wins over brake', () => {
    expect(thrustMode(true, false)).toBe('boost')
    expect(thrustMode(false, true)).toBe('brake')
    expect(thrustMode(false, false)).toBe('cruise')
    expect(thrustMode(true, true)).toBe('boost')
  })
  it('an empty tank with E held cruises (the gated boost is false)', () => {
    let t = newTank(); let boosting = true
    for (let x = 0; x < BOOST_TANK + 1; x += 1 / 60) { const r = stepTank(t, true, 1 / 60); t = r.tank; boosting = r.boosting }
    expect(t.locked).toBe(true)
    expect(thrustMode(boosting, false)).toBe('cruise')
  })
})
