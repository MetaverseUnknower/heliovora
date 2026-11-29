// Struggling against a tendril, seen (pure; playtest: "when you are hitting A/D to struggle out of a tendril, it should
// show you trying to spin in either direction, but not being able to. so sort of a nudge to one direction and back to
// show the struggle"). Each press kicks the ship's bank toward that side; a stiff spring (the tendril) snaps it back,
// with a little overshoot. Degrees.
export type Struggle = { bank: number; vel: number }
export const newStruggle = (): Struggle => ({ bank: 0, vel: 0 })
const KICK = 620 // degrees a second, per press
const STIFF = 120 // the tendril's pull back to level
const DAMP = 11

/** One frame: `kick` -1 (A, left) / 1 (D, right) on a press, 0 otherwise. */
export function struggleStep(s: Struggle, kick: number, dt: number): Struggle {
  let vel = s.vel + kick * KICK
  vel += (-STIFF * s.bank - DAMP * vel) * dt
  const bank = Math.max(-50, Math.min(50, s.bank + vel * dt))
  return { bank, vel }
}
