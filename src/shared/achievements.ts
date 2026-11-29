// Achievements (pure; playtest: "add leaderboards and achievements. for example, one achievement would be completing a
// run without any hull damage. another might be from your first shot hitting rift tissue. another might be for
// slingshotting yourself around the star a certain way"). Decided by the server (run.ts), kept per wallet.
import { fighterTraits } from './fighterTraits'
import { BOOST, RAM_DMG, VMAX } from './tuning'

export const ACHIEVEMENTS = [
  'victory', // win a run
  'untouched', // win without your fighter taking any hull damage
  'bullseye', // your first shot of a run hits rift tissue
  'slingshot', // near the star, faster than any engine can push you: only gravity gets you there
  'lone', // win alone
  'escape', // struggle free of a tendril yourself
  'wingmate', // shoot a wingmate free of a tendril
  'untouchable', // dodge five tendril strikes in one run
  'kamikaze' // ram the star hard enough to tear a real piece out of it
] as const
export type Achievement = (typeof ACHIEVEMENTS)[number]

/** Slingshot: beat your own fighter's boost by SLINGSHOT_OVER m/s within SLINGSHOT_NEAR of the star's surface, for 2
 *  position reports running: only the star's gravity gets you past your engines. It was VMAX - 1 for everyone
 *  (playtest: "how fast do i have to go to get slingshot? It feels pretty hard to get"): pinned to the hard cap. */
export const SLINGSHOT_OVER = 6
export const SLINGSHOT_REPORTS = 2
/** ...and out past SLINGSHOT_NEAR again within this, alive: round the star, not into it. */
export const SLINGSHOT_OUT_MS = 8000
export const slingshotSpeed = (fighterId: number) => Math.min(VMAX - 2, BOOST * fighterTraits(fighterId).boostSpeed + SLINGSHOT_OVER)
export const SLINGSHOT_NEAR = 150
/** Untouchable: tendril strikes dodged (rolling as it strikes) in one run. */
export const DODGES_FOR = 5
/** Kamikaze: ram damage at least this much (of RAM_DMG at full speed). */
export const KAMIKAZE_RAM = RAM_DMG * 0.7
