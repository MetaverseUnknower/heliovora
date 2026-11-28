// The radar (pure): a top-down dish turned with your heading, ahead at the top. Positions are fractions of the dish's
// radius; anything beyond `range` sits on the rim. `above` says how far above (or below, negative) it is.
const RAD = Math.PI / 180

export function radarBlip(me: { x: number; y: number; z: number; yaw: number }, p: { x: number; y: number; z: number }, range: number) {
  const dx = p.x - me.x
  const dz = p.z - me.z
  const c = Math.cos(me.yaw * RAD)
  const s = Math.sin(me.yaw * RAD)
  let x = (dx * c - dz * s) / range
  let y = (dx * s + dz * c) / range
  const l = Math.hypot(x, y)
  if (l > 1) {
    x /= l
    y /= l
  }
  return { x, y, above: (p.y - me.y) / range }
}
