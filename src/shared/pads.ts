// The hangar's seat pads (pure): walk on to claim a seat, step off to give it up (playtest: "people can walk into them
// and claim them, not click them"). A short dwell, so walking across one on the way to another doesn't claim it.
export type Pad = { fighter: number; seat: 'pilot' | 'copilot'; x: number; z: number }
export type PadIntent = { kind: 'board'; fighter: number; seat: 'pilot' | 'copilot' } | { kind: 'leave' }
export type PadWalk = { pad: number; since: number; claimed: boolean }

export const PAD_R = 1.3 // metres: the pads are circles 2.6 m across
export const PAD_DWELL_S = 0.35

export const newPadWalk = (): PadWalk => ({ pad: -1, since: 0, claimed: false })

/** The pad under someone standing at p (on the deck, within PAD_R of its centre), or -1. */
export function padAt(p: { x: number; y: number; z: number }, pads: Pad[]): number {
  if (p.y > 1.5) return -1
  return pads.findIndex((d) => Math.hypot(p.x - d.x, p.z - d.z) <= PAD_R)
}

export function padStep(
  s: PadWalk, pad: number, t: number, pads: Pad[], seat: { fighter: number; seat: 'pilot' | 'copilot' } | null, phase: string
): { state: PadWalk; intent: PadIntent | null } {
  const holds = (i: number) => i >= 0 && !!seat && pads[i].fighter === seat.fighter && pads[i].seat === seat.seat
  if (pad !== s.pad) {
    // stepped off the pad you hold before the launch: the seat's free again
    const leave = pad < 0 && holds(s.pad) && (phase === 'waiting' || phase === 'countdown')
    return { state: { pad, since: t, claimed: false }, intent: leave ? { kind: 'leave' } : null }
  }
  if (pad >= 0 && !s.claimed && t - s.since >= PAD_DWELL_S) {
    const d = pads[pad]
    return { state: { ...s, claimed: true }, intent: holds(pad) ? null : { kind: 'board', fighter: d.fighter, seat: d.seat } }
  }
  return { state: s, intent: null }
}
