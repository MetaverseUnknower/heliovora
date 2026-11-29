// Each fighter's quiet trait (pure; playtest: "the center one is the fastest and has the most boost. the two closest
// to the center have faster guns, and the outer two have stronger shields or something. But these are quiet traits
// not listed."). By hangar spot: 0 and 4 the outer pair, 1 and 3 beside the centre, 2 the centre. Nothing in the game
// says so; you feel it.
import { FIRE_INTERVAL } from './tuning'

export type FighterTraits = {
  cruise: number // × the engines' governor (CRUISE)
  boostSpeed: number // × the governor while boosting (BOOST)
  tank: number // × the boost tank's length (BOOST_TANK)
  fireInterval: number // seconds between shots, held
  armor: number // × the damage it takes (the star itself still kills outright)
}

const PLAIN: FighterTraits = { cruise: 1, boostSpeed: 1, tank: 1, fireInterval: FIRE_INTERVAL, armor: 1 }

export function fighterTraits(id: number): FighterTraits {
  if (id === 2) return { ...PLAIN, cruise: 1.1, boostSpeed: 1.1, tank: 1.5 }
  if (id === 1 || id === 3) return { ...PLAIN, fireInterval: 0.12 }
  if (id === 0 || id === 4) return { ...PLAIN, armor: 0.8 }
  return PLAIN
}
