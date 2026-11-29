import { describe, expect, it } from 'vitest'
import { PHONE_RAMP_S, stepPhoneStick } from '../src/shared/phoneStick'

// the phone's joystick reaches the scene as on / off (playtest: "the controls are too sensitive on mobile"): a turn
// builds while you hold it, so a tap nudges and a hold turns hard
describe('phone stick', () => {
  it('a tap only nudges', () => {
    const v = stepPhoneStick(0, 1, 0.1)
    expect(v).toBeGreaterThan(0)
    expect(v).toBeLessThan(0.2)
  })
  it('a hold reaches a full turn after PHONE_RAMP_S', () => {
    let v = 0
    for (let t = 0; t < PHONE_RAMP_S; t += 1 / 60) v = stepPhoneStick(v, 1, 1 / 60)
    expect(v).toBeCloseTo(1, 1)
    expect(stepPhoneStick(1, 1, 1)).toBe(1)
  })
  it('letting go stops the turn quickly', () => {
    expect(stepPhoneStick(1, 0, 0.1)).toBe(0)
  })
  it('the other way starts from zero, not from full', () => {
    const v = stepPhoneStick(1, -1, 1 / 60)
    expect(v).toBeLessThanOrEqual(0)
    expect(v).toBeGreaterThan(-0.1)
  })
})
