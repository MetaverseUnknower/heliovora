// Leaving the scene, with a grace period (pure; playtest: "i got left behind by a mission again"). The server heard a
// launching pilot "leave" the moment their avatar was teleported into its parking box, emptied the seat and abandoned
// the run 1.7 s after launch. Now someone who leaves is only unseated if they're still gone LEAVE_GRACE_S later.
export const LEAVE_GRACE_S = 5
export type Grace = Record<string, number> // who left, and when (s)
export const newGrace = (): Grace => ({})
export const noteLeft = (g: Grace, id: string, t: number): Grace => ({ ...g, [id]: g[id] ?? t })
export function noteEntered(g: Grace, id: string): Grace {
  const n = { ...g }
  delete n[id]
  return n
}
/** Those gone longer than the grace (to unseat now), and the rest still waiting. */
export function takeDue(g: Grace, t: number): { state: Grace; due: string[] } {
  const due = Object.keys(g).filter((id) => t - g[id] >= LEAVE_GRACE_S)
  const state = { ...g }
  for (const id of due) delete state[id]
  return { state, due }
}
