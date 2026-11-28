// Every number in the game rules, in one place. Flight values carry over from Pod Squadron (tuned through its
// playtests); the rest are starting points for Task 12's tuning.

// ---- flight
export const CRUISE = 25
export const BOOST = 42
export const BRAKE = 12
export const SPEED_EASE = 2.5
export const TURN_RATE = 85 // deg/s at full stick
export const TURN_EASE = 7 // how fast the turn rate follows the stick
export const MAX_PITCH = 70
export const BANK_DEG = 40
export const TILT_EASE = 6
export const BOOST_TANK = 4
export const BOOST_DELAY = 0.75
export const BOOST_REFILL_S = 8
export const BOOST_UNLOCK = 0.25
export const ROLL_TIME = 0.6
export const ROLL_COOLDOWN = 3
export const DASH_SPEED = 45
export const UTURN_TIME = 1.2
export const FIRE_INTERVAL = 0.15
// ---- the arena edge and the star's pull
export const EDGE_SOFT = 15 // metres inside the edge where the turn-back starts
export const PULL_MAX = 9 // m/s² at the corona
// ---- the boss
// playtest (Nov 28, "not realistically defeatable within 5 minutes"): was 320 and 3000 ms. The sim's person-like pilot
// (lands a shot a quarter of the open time) now wins solo in ~3 min, a sharp one in ~1 min (tests/sim.test.ts)
export const BOSS_HP_PER_FIGHTER = 120
export const HIT_DMG = 1
export const CLOSED_DMG = 0.05 // fraction of HIT_DMG for a shot that isn't into the open core
export const FIRST_MS = 2500
export const WINDUP_MS = [1400, 1100, 800]
export const EVERY_MS = [4500, 3600, 2800]
export const OPEN_MS = 3500 // the rift's open window, after each attack
export const ROAR_MS = 1800
export const CATCH_R = 7
// m/s the tendril's tip follows you through the wind-up: faster than cruise (25), slower than a boost (42)
export const TENDRIL_TRACK = 30
export const HELD_MAX_MS = 7000
export const INHALE_MS = 3500
export const PHASE_AT = [0.66, 0.33]
export const TENDRIL_HP = 12
export const FLARE_SPEED = 40
export const FLARE_SPREAD = 12 // degrees
// attack weights per phase: tendril, flare, inhale
export const WEIGHTS = [
  [0.5, 0.3, 0.2],
  [0.55, 0.3, 0.15],
  [0.6, 0.3, 0.1]
]
// ---- the run
export const SEATS_PER_FIGHTER = 2
export const FIGHTERS = 4
export const COUNTDOWN_S = 30
export const LAUNCH_S = 8
export const RELAUNCH_S = 5
export const HULL = 100
export const HELD_DPS = 6
export const CORONA_DPS = 30
export const FLARE_DMG = 10
export const RESERVE_BASE = 3
export const END_S = 15 // long enough to watch the star burn gold again
// playtest ("way too far away from the star to actually hit it"): was 160 m, which meant closing to ~120 m of the
// surface in a 500 m arena. Measured from the star's centre; the guns reach GUN_RANGE from the ship.
export const HIT_RANGE = 360
/** a flying pilot not heard from for this long is taken to have gone (see run.ts) */
export const QUIET_MS = 30000
export const GUN_RANGE = 380
export const MAX_HITS_PER_S = 8
export const ROLL_DODGE_MS = 700 // a reported roll counts as rolling for this long
// ---- the dark (user amendment): it sleeps until shot; its light blinds, and blindness is its opening
export const WAKE_MS = 1500
export const SHAFT_HALF_DEG = 6
export const SHAFT_RATE = 9 // deg/s
export const BLIND_MS = 1600
export const BLIND_WINDUP_MS = 600
export const BLIND_COOLDOWN_MS = 6000
