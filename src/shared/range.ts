// The range readout by the radar (pure): whether your shots count from here (the server counts hits within HIT_RANGE
// of the star's centre), and how far the star's surface is, or how much closer to get. A key for i18n.ts and metres.
import { ARENA } from './arena'
import { HIT_RANGE } from './tuning'

/** Metres, rounded to 10 past 50 so the number doesn't flicker as you fly; at least 1. */
const metres = (m: number) => Math.max(1, m > 50 ? Math.round(m / 10) * 10 : Math.ceil(m))

export function rangeReadout(distToCentre: number): { inRange: boolean; key: 'inRange' | 'outRange'; m: number } {
  if (distToCentre <= HIT_RANGE) return { inRange: true, key: 'inRange', m: metres(distToCentre - ARENA.starR) }
  return { inRange: false, key: 'outRange', m: metres(distToCentre - HIT_RANGE) }
}
