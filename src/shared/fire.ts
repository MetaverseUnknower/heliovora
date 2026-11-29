// Fire cadence (pure): a press fires at once; holding fires every FIRE_INTERVAL; a long frame fires at most one shot.
import { FIRE_INTERVAL } from './tuning'

export interface FireState { cooldown: number }
export const newFire = (): FireState => ({ cooldown: 0 })

export function stepFire(s: FireState, pressed: boolean, held: boolean, dt: number, interval = FIRE_INTERVAL): { state: FireState; shoot: boolean } {
  const cooldown = Math.max(0, s.cooldown - dt)
  if (pressed || (held && cooldown < 1e-9)) return { state: { cooldown: interval }, shoot: true } // interval: fighterTraits
  return { state: { cooldown: held ? cooldown : 0 }, shoot: false }
}
