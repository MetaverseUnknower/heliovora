// The phone's joystick reaches a scene as four on / off directions, so steering by it turned at full rate the moment
// you touched it (playtest: "the controls are too sensitive on mobile"). Each axis now builds toward a full turn over
// PHONE_RAMP_S while held, so a tap nudges the nose and a hold turns hard; letting go, or pushing the other way,
// starts again from zero.
export const PHONE_RAMP_S = 0.7

export function stepPhoneStick(v: number, target: number, dt: number): number {
  if (target === 0 || Math.sign(v) === -Math.sign(target)) return 0
  const step = dt / PHONE_RAMP_S
  return target > 0 ? Math.min(target, v + step) : Math.max(target, v - step)
}
