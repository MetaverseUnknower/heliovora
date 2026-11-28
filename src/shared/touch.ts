/** A tap's side of the screen (from Pod Squadron). Unknown position or size counts as the right side, so a tap is
 *  never silently lost. */
export function onRightHalf(x: number | undefined, screenW: number | undefined): boolean {
  if (x === undefined || !Number.isFinite(x) || !screenW) return true
  return x >= screenW / 2
}
