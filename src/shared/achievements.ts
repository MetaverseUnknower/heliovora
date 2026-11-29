// Achievements (pure; playtest: "add leaderboards and achievements. for example, one achievement would be completing a
// run without any hull damage. another might be from your first shot hitting rift tissue. another might be for
// slingshotting yourself around the star a certain way"). Decided by the server (run.ts), kept per wallet.
import { RAM_DMG, VMAX } from './tuning'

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

/** Slingshot: this fast (m/s) within SLINGSHOT_NEAR of the star's surface, held for 3 of your position reports. Every
 *  governor is below it (the centre fighter's boost: 121), so only a dive through the star's gravity gets there. */
export const SLINGSHOT_SPEED = VMAX - 1
export const SLINGSHOT_NEAR = 150
/** Untouchable: tendril strikes dodged (rolling as it strikes) in one run. */
export const DODGES_FOR = 5
/** Kamikaze: ram damage at least this much (of RAM_DMG at full speed). */
export const KAMIKAZE_RAM = RAM_DMG * 0.7
