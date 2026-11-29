// Asking the server for your saved records (playtest: "why none of my achievements are showing on the board anymore"):
// the server used to send your achievements, records and settings once per server session, the moment you entered,
// so rejoining a server that was still up (or a welcome that beat your client's connection) left the wall empty. Now
// the client says hello once connected, and again every HELLO_EVERY_S until the welcome comes back.
import { Achievement } from './achievements'

export const HELLO_EVERY_S = 2

/** Time to ask (again)? Never once welcomed. */
export const helloDue = (lastSent: number | undefined, welcomed: boolean, now: number) =>
  !welcomed && (lastSent === undefined || now - lastSent >= HELLO_EVERY_S)

/** The server's list added to what this client has: one earned since the server read them is never dropped. */
export const mergeAchievements = (have: readonly Achievement[], saved: readonly Achievement[]): Achievement[] => [
  ...have,
  ...saved.filter((x, i) => !have.includes(x) && saved.indexOf(x) === i)
]
