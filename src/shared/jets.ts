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
