// Every number in the game rules, in one place. Flight values carry over from Pod Squadron (tuned through its
// playtests); the rest are starting points for Task 12's tuning.

// ---- flight: six degrees of freedom, momentum, and the star's gravity (playtest, Nov 28: slingshot round the star)
export const CRUISE = 35 // m/s: the engines' governor (they add no speed along the nose past it)
export const BOOST = 110 // the governor while boosting (playtest: "a lot more boost"; was 60)
export const VMAX = 125 // nothing goes faster, slingshot included
export const THRUST = 12 // m/s² forward (W) and back (S)
export const BOOST_THRUST = 40 // m/s² more forward while boosting (was 12)
export const LIFT_THRUST = 10 // m/s² up (Space) and down (Shift), along the ship's own up
export const STRAFE_THRUST = 10 // m/s² left (A) and right (D), along the ship's own right
export const REVERSE = 20 // m/s: reverse thrust's governor
export const DRAG = 0.15 // per second: light, so momentum carries (~300 m from cruise) and a slingshot keeps its speed
export const TURN_RATE = 220 // deg/s yaw and pitch at full stick (playtest: "a lot more sensitive"; was 85)
export const ROLL_RATE = 150 // deg/s roll (3 / 4)
export const BOOST_TANK = 5
export const BOOST_DELAY = 0.75
export const BOOST_REFILL_S = 6
export const BOOST_UNLOCK = 0.25
export const ROLL_TIME = 0.6 // the dodge roll (1)
export const ROLL_COOLDOWN = 3
export const DODGE_IMPULSE = 22 // m/s sideways kick
export const UTURN_TIME = 1.2 // the flip (2)
export const FIRE_INTERVAL = 0.15
// ---- the arena edge and the star's gravity
export const EDGE_SOFT = 15 // metres inside the edge where the push back starts
export const GRAV_GM = 200000 // g = GRAV_GM / r²: 5 m/s² at 200 m, 2.2 at 300 (capped at GRAV_CAP from ~135 m in)
// playtest (lost, 311 hull to the corona): was 16, above THRUST, so anyone a tendril left near the corona with an empty
// boost tank fell in and burned. Now just under THRUST: cruise always climbs out, if slowly; a boost quickly.
export const GRAV_CAP = 11
export const GRAV_INHALE_CAP = 22 // while it inhales (×3): still under THRUST + BOOST_THRUST, so a boost escapes
// ---- the boss
// playtest (Nov 28, "not realistically defeatable within 5 minutes"): was 320 and 3000 ms. The sim's person-like pilot
// (lands a shot a quarter of the open time) now wins solo in ~3 min, a sharp one in ~1 min (tests/sim.test.ts)
export const BOSS_HP_PER_FIGHTER = 180 // playtest (Nov 28, real solo wins in 1:36, 1:44, 2:07 with 380 m guns and 6DOF): was 120
/** Each crewed fighter after the first adds this much of BOSS_HP_PER_FIGHTER (boss.ts bossHpFor; was 1). */
export const TEAM_HP_EXTRA = 0.25 // playtest Nov 30: "only add 25% of health per player because some people really struggle with the controls" (was 0.5)
export const HIT_DMG = 1
/** Kamikaze (playtest: "kamikaze attacks do have an effect on the star ... based on velocity"): flying into the star
 *  tears off up to RAM_DMG (a sixth of a solo star), rising from nothing at RAM_MIN m/s to all of it at VMAX. It costs
 *  the fighter (a spare). */
export const RAM_DMG = 30
export const RAM_MIN = 30
/** A kamikaze into the open rift (playtest: "a kamikaze hit in the rift takes out a substantial amount of damage and
 *  shows everyone a cutscene"): this share of the star's full health at full speed (half of it at the least), within
 *  RIFT_RAM_R × starR of the rift's middle; then RIFT_CUT_MS for everyone to watch it, the fight held. */
export const RIFT_RAM_FRAC = 0.3
export const RIFT_RAM_R = 0.5
export const RIFT_CUT_MS = 4500
/** Swapping seats in flight (playtest: "a button to swap pilot and copilot"): both crew ask within this. */
export const SWAP_MS = 10000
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
export const TENDRIL_HP = 9 // playtest (lost, 17 grabs, 336 hull held): was 12. A struggle takes 1, a gun hit 2
export const FLARE_SPEED = 40
export const FLARE_SPREAD = 12 // degrees
/** Phase 3, the star turned into a full weapon (spec: "constant flares"): on top of its attacks, a volley of this many
 *  flares every SURGE_MS at someone it isn't holding, open or not, so the last third is never a quiet shooting gallery. */
export const SURGE_MS = 5000
export const SURGE_FLARES = 2
// attack weights per phase: tendril, flare, inhale
export const WEIGHTS = [
  [0.5, 0.3, 0.2],
  [0.55, 0.3, 0.15],
  [0.6, 0.3, 0.1]
]
// ---- the run
export const SEATS_PER_FIGHTER = 2
export const FIGHTERS = 5 // up to ten players: a pilot and a gunner each (playtest: "a 5th ship")
export const COUNTDOWN_S = 30
export const LAUNCH_S = 8
export const RELAUNCH_S = 5
export const HULL = 100
export const HELD_DPS = 4 // playtest: was 6
export const CORONA_DPS = 15 // playtest (lost, 311 hull to the corona): was 30
export const FLARE_DMG = 10
/** Hull a second inside a plasma arc (playtest: "make the arcs burn you if you fly through them"). */
export const ARC_DPS = 25
export const RESERVE_BASE = 3
export const END_S = 15 // long enough to watch the star burn gold again
// playtest ("way too far away from the star to actually hit it"): was 160 m, which meant closing to ~120 m of the
// surface in a 500 m arena. Measured from the star's centre; the guns reach GUN_RANGE from the ship.
export const HIT_RANGE = 360
/** a flying pilot not heard from for this long is taken to have gone (see run.ts) */
export const QUIET_MS = 30000
export const GUN_RANGE = 380
export const MAX_HITS_PER_S = 10 // the faster guns (fighterTraits) fire 8.3 a second
export const ROLL_DODGE_MS = 700 // a reported roll counts as rolling for this long
// ---- the dark (user amendment): it sleeps until shot; its light blinds, and blindness is its opening
export const WAKE_HITS = 3 // shots it takes to wake (playtest: "the first three shots 'wake it up'")
export const WAKE_MS = 1500
export const SHAFT_HALF_DEG = 6
export const SHAFT_RATE = 9 // deg/s
export const BLIND_MS = 1600
export const BLIND_WINDUP_MS = 600
export const BLIND_COOLDOWN_MS = 6000
