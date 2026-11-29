// Cockpit callouts (pure; playtest: "verbal callouts in different languages that sound like aeronautic warning
// systems"): a calm synthetic voice, like a jet's warning system, calling what matters as it starts. One line at a
// time, the most urgent first, each with its own cooldown, a short gap between any two; a call that's stopped being
// true by the time it could be said is dropped. The voice files are assets/sounds/vo/<lang>/<key>.mp3
// (tools/callouts.py).
import { CALLOUT_LENGTHS } from './calloutLengths'

/** Every line, most urgent first. */
export const CALLOUTS = [
  'caught', 'tendril', 'plasma', 'hullCritical', 'down', 'wingmate', 'tooClose', 'inhale', 'boundary', 'riftOpen', 'starCritical',
  'hullDamage', 'outOfRange', 'relaunch', 'lastSpare', 'inRange'
] as const
export type Callout = (typeof CALLOUTS)[number]

export type CalloutIn = {
  tendrilOnMe: boolean // a tendril is winding up at you
  inArc: boolean // inside a plasma arc (it burns fast: plasmaArcs.ts)
  held: boolean // a tendril has you
  wingmateHeld: boolean // it has someone else
  tooClose: boolean // inside the corona's reach
  outOfBounds: boolean // leaving the arena
  firedOutOfRange: boolean // you fired this frame from too far away
  inRange: boolean
  riftOpen: boolean
  inhale: boolean // the star is drawing everyone in
  hull: number // 0..100
  starHp: number // 0..1
  down: boolean // you've been shot down
  flying: boolean // you're out there (pilot or copilot)
  reserve: number // spare fighters left
}

/** Seconds before the same line can be said again. */
const COOLDOWN: Record<Callout, number> = {
  caught: 10, tendril: 6, plasma: 8, hullCritical: 20, down: 5, wingmate: 12, tooClose: 10, inhale: 12, boundary: 10, riftOpen: 8,
  starCritical: 60, hullDamage: 20, outOfRange: 10, relaunch: 5, lastSpare: 30, inRange: 25
}
/** A breath after each line before the next: lines wait out the one before (its longest recording, calloutLengths.ts). */
export const GAP = 0.4
/** One-off events stay sayable this long; conditions only while they're true. */
const EVENT_TTL = 6

type Conditions = Partial<Record<Callout, boolean>>
export type Callouts = {
  was: Conditions
  last: Partial<Record<Callout, number>>
  pending: Partial<Record<Callout, number>>
  freeAt: number // when the line being said has finished
  saying?: Callout // the line being said (until freeAt)
  wasDown: boolean
}

export const newCallouts = (): Callouts => ({ was: {}, last: {}, pending: {}, freeAt: -Infinity, wasDown: false })

/** What's true right now, line by line. */
function conditions(i: CalloutIn): Conditions {
  return {
    caught: i.held,
    tendril: i.tendrilOnMe && !i.held,
    plasma: i.inArc && !i.held,
    hullCritical: i.hull < 30 && i.hull > 0,
    wingmate: i.wingmateHeld && !i.held,
    tooClose: i.tooClose,
    inhale: i.inhale,
    boundary: i.outOfBounds,
    riftOpen: i.riftOpen,
    starCritical: i.starHp < 0.25 && i.starHp > 0,
    hullDamage: i.hull < 60 && i.hull >= 30,
    inRange: i.inRange
  }
}
const EVENTS: Callout[] = ['down', 'outOfRange', 'relaunch', 'lastSpare']
/** Said the moment they start or not at all (playtest: RIFT OPEN came as the 3.5 s rift was closing, after the tendril
 *  warning finished): they cut off whatever's being said, unless it's one of KEEP, and are dropped after FRESH_S. */
const URGENT: Callout[] = ['riftOpen']
const KEEP: Callout[] = ['caught', 'plasma', 'down']
const FRESH_S = 1

export function calloutStep(s: Callouts, i: CalloutIn, now: number): { state: Callouts; say?: Callout } {
  const c = conditions(i)
  const pending = { ...s.pending }
  const last = { ...s.last }
  const queue = (k: Callout) => {
    if (now - (last[k] ?? -Infinity) >= COOLDOWN[k] && pending[k] === undefined) pending[k] = now
  }
  // what just started
  for (const k of Object.keys(c) as Callout[]) if (c[k] && !s.was[k]) queue(k)
  // down (shot down, or into the star): that's all it says now; whatever it was saying is cut off and anything waiting
  // dropped (playtest: "make sure the 'pull away, pull away' message never plays after I have already crashed")
  let freeAt = s.freeAt
  if (i.down && !s.wasDown) {
    for (const k of Object.keys(pending) as Callout[]) delete pending[k]
    queue('down')
    freeAt = now
  }
  if (i.flying && s.wasDown) {
    queue('relaunch')
    if (i.reserve <= 0) queue('lastSpare')
  }
  if (i.firedOutOfRange) queue('outOfRange')
  const state: Callouts = { was: c, last, pending, freeAt, saying: s.saying, wasDown: i.down || (s.wasDown && !i.flying) }

  // on the deck or watching: nothing's said, and nothing waits to be
  if (!i.flying && !i.down) return { state: { ...state, pending: {} } }

  // drop what's no longer true (conditions) or too old (events)
  for (const k of Object.keys(pending) as Callout[]) {
    const stale = EVENTS.includes(k) ? now - pending[k]! > EVENT_TTL : !c[k] || (URGENT.includes(k) && now - pending[k]! > FRESH_S)
    if (stale) delete pending[k]
  }
  // an urgent line cuts in over anything but KEEP (the client plays each line over the last on one channel)
  const urgent = URGENT.find((k) => pending[k] !== undefined)
  if (urgent && now < state.freeAt && state.saying && !KEEP.includes(state.saying) && state.saying !== urgent) state.freeAt = now
  if (now < state.freeAt) return { state }
  const next = CALLOUTS.find((k) => pending[k] !== undefined)
  if (!next) return { state }
  delete pending[next]
  last[next] = now
  return { state: { ...state, freeAt: now + (CALLOUT_LENGTHS[next] ?? 2) + GAP, saying: next }, say: next }
}
