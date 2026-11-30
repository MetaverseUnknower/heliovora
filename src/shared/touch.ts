/** A tap's side of the screen (from Pod Squadron). Unknown position or size counts as the right side, so a tap is
 *  never silently lost. */
export function onRightHalf(x: number | undefined, screenW: number | undefined): boolean {
  if (x === undefined || !Number.isFinite(x) || !screenW) return true
  return x >= screenW / 2
}

export type PadButton = 'fire' | 'boost' | 'dodge' | 'uturn'
/** The phone's flying buttons for a seat: a pilot (and practice) gets all four; a gunner only fires (spec: "the
 *  copilot can't steer"), so boost, dodge and U-turn, which do nothing from the turret, aren't shown to them. */
export const padButtons = (seat: 'pilot' | 'copilot'): PadButton[] => (seat === 'copilot' ? ['fire'] : ['fire', 'boost', 'dodge', 'uturn'])
