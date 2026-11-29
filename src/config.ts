/** The scene is PARCELS_SIDE × PARCELS_SIDE parcels; scene.json must match. */
export const PARCELS_SIDE = 96 // playtest: "can we make the scene larger then? i want more room to fly around" (was 64)
/** The no-server fallback: true runs the whole run inside each visitor's own scene (single player only). Set it if
 *  the assigned World can't run an authoritative Multiplayer Server. */
export const LOCAL_RUN = false
/** Debug: board pilot 0 on arrival and launch at once. False for the submission. */
export const DEBUG = false
/** Debug: the pilot flies itself (circles the star, fires when facing it) so the fight can be watched. False to ship. */
export const DEBUG_BOT = false
/** Debug: when the star wakes, knock it down to this fraction of its health (1 = off), to watch the late fight. */
export const DEBUG_BOSS_HP = 1
/** Debug: the server puts a fake pilot in fighter 0 that circles the star, so a lone client can ride as copilot. */
export const DEBUG_FAKE_PILOT = false
