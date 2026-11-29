// The boost tank (pure): drains while boosting, refills after a short pause, and an empty tank locks until it is back to BOOST_UNLOCK.
import { BOOST_TANK, BOOST_DELAY, BOOST_REFILL_S, BOOST_UNLOCK } from './tuning'

export interface BoostTank { level: number; sinceUse: number; locked: boolean }
export const newTank = (): BoostTank => ({ level: 1, sinceUse: BOOST_DELAY, locked: false })

export function stepTank(t: BoostTank, wantBoost: boolean, dt: number, size = 1): { tank: BoostTank; boosting: boolean } {
  const boosting = wantBoost && !t.locked && t.level > 0
  if (boosting) {
    const level = Math.max(0, t.level - dt / (BOOST_TANK * size)) // a bigger tank (fighterTraits) lasts longer
    return { tank: { level, sinceUse: 0, locked: level === 0 }, boosting: level > 0 }
  }
  const sinceUse = wantBoost ? 0 : t.sinceUse + dt   // the delay counts from letting go, even on an empty tank
  const level = sinceUse >= BOOST_DELAY ? Math.min(1, t.level + dt / BOOST_REFILL_S) : t.level
  return { tank: { level, sinceUse, locked: t.locked && level < BOOST_UNLOCK }, boosting: false }
}

/** The thrust the pod shows and sounds: boost only while the tank allows it (the gated flag), brake otherwise, else cruise */
export const thrustMode = (boosting: boolean, brake: boolean): 'boost' | 'brake' | 'cruise' => (boosting ? 'boost' : brake ? 'brake' : 'cruise')
