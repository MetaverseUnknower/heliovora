// The hangar's seat pads (pure): walk on to claim a seat, step off to give it up (playtest: "people can walk into them
// and claim them, not click them"). A short dwell, so walking across one on the way to another doesn't claim it.
export type Pad = { fighter: number; seat: 'pilot' | 'copilot'; x: number; z: number }
export type PadIntent = { kind: 'board'; fighter: number; seat: 'pilot' | 'copilot' } | { kind: 'leave' }
/** `awaySince`: when you stepped off the seat you hold (it's given up after PAD_LEAVE_S off it), or null. */
export type PadWalk = { pad: number; since: number; claimed: boolean; awaySince: number | null }

export const PAD_R = 1.3 // metres: the pads are circles 2.6 m across
export const PAD_DWELL_S = 0.35
/** Off your own pad this long before the seat's given up: a jump or a stumble doesn't lose it (playtest). */
export const PAD_LEAVE_S = 1
/** Above a pad up to this high still counts as on it: you're jumping on it. */
const PAD_TOP = 4.5

export const newPadWalk = (): PadWalk => ({ pad: -1, since: 0, claimed: false, awaySince: null })

/** The pad under someone at p (within PAD_R of its centre, on it or jumping over it), or -1. */
export function padAt(p: { x: number; y: number; z: number }, pads: Pad[]): number {
  if (p.y > PAD_TOP) return -1
  return pads.findIndex((d) => Math.hypot(p.x - d.x, p.z - d.z) <= PAD_R)
}

export function padStep(
  s: PadWalk, pad: number, t: number, pads: Pad[], seat: { fighter: number; seat: 'pilot' | 'copilot' } | null, phase: string,
  airborne = false
): { state: PadWalk; intent: PadIntent | null } {
  // in the air (a jump, a double jump, a glide) you're not stepping off anything, however far you drift: only standing
  // off your pad counts, timed from when you land (playtest: "i am still getting left behind on games if i jump"; the
  // explorer's double jump and glide outlast PAD_LEAVE_S)
  if (pad < 0 && airborne) return { state: { ...s, awaySince: null }, intent: null }
  const holds = (i: number) => i >= 0 && !!seat && pads[i].fighter === seat.fighter && pads[i].seat === seat.seat
  const beforeLaunch = phase === 'waiting' || phase === 'countdown'
  if (pad !== s.pad) {
    // stepped off the pad you hold before the launch: the seat's freed if you stay off (below); back on, it's kept
    const away = pad < 0 && holds(s.pad) && beforeLaunch ? t : pad < 0 ? s.awaySince : null
    return { state: { pad, since: t, claimed: false, awaySince: away }, intent: null }
  }
  if (s.awaySince !== null && pad < 0) {
    if (!beforeLaunch || !seat) return { state: { ...s, awaySince: null }, intent: null }
    if (t - s.awaySince >= PAD_LEAVE_S) return { state: { ...s, awaySince: null }, intent: { kind: 'leave' } }
  }
  if (pad >= 0 && !s.claimed && t - s.since >= PAD_DWELL_S) {
    const d = pads[pad]
    return { state: { ...s, claimed: true }, intent: holds(pad) ? null : { kind: 'board', fighter: d.fighter, seat: d.seat } }
  }
  return { state: s, intent: null }
}
