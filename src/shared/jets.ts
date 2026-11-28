// The visible thrusters (pure): how hard each group of jets fires for what the pilot is pushing. A jet fires opposite
// the push: strafing right fires the left side's jets, climbing the belly's. 0 = off, 1 = full; the main engines go
// past 1 on a boost (playtest: "visible boosters that shoot out showing what direction you're moving it in").
export type JetLevels = { main: number; retro: number; port: number; starboard: number; belly: number; roof: number; rollRight: number; rollLeft: number }

export function jetLevels(i: { thrust: number; strafe: number; lift: number; roll: number; boost: boolean }): JetLevels {
  const pos = (v: number) => Math.max(0, Math.min(1, v))
  return {
    main: pos(i.thrust) + (i.boost ? 1.6 : 0),
    retro: pos(-i.thrust),
    port: pos(i.strafe),
    starboard: pos(-i.strafe),
    belly: pos(i.lift),
    roof: pos(-i.lift),
    rollRight: pos(i.roll),
    rollLeft: pos(-i.roll)
  }
}

// ---- on the wire: one bit per jet group, one for the boost, so wingmates see each other's thrusters
const GROUPS: (keyof JetLevels)[] = ['main', 'retro', 'port', 'starboard', 'belly', 'roof', 'rollRight', 'rollLeft']
const BOOST_BIT = 256

export function packJets(l: JetLevels): number {
  let bits = 0
  GROUPS.forEach((g, k) => {
    const v = g === 'main' ? l.main - (l.main >= 1.6 ? 1.6 : 0) : l[g]
    if (v > 0.5) bits |= 1 << k
  })
  if (l.main >= 1.6) bits |= BOOST_BIT
  return bits
}

export function unpackJets(bits: number): JetLevels {
  const ok = Number.isInteger(bits) && bits >= 0 && bits < 512
  const on = (k: number) => (ok && bits & (1 << k) ? 1 : 0)
  const l = Object.fromEntries(GROUPS.map((g, k) => [g, on(k)])) as JetLevels
  if (ok && bits & BOOST_BIT) l.main += 1.6
  return l
}
