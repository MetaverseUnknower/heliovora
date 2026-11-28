// Pose sequence numbers for this client's fighter. They only ever go up — across stops, relaunches and runs — so the
// server and every viewer's smoother accept them; a relaunch jumps by 1000 so viewers snap instead of gliding.
let last = 0
export function nextSeq(relaunch = false): number {
  last = relaunch ? last + 1000 : last + 1
  return last
}
