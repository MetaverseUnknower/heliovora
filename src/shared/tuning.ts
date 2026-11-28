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
