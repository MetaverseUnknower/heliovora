// The server's clock as seen from here (pure). The explorer's scene clock drifts against the server's (seen in the
// explorer, Nov 28: 7–30 s apart after a minute), so only the newest sample is trusted; the server republishes its
// clock every second, so the estimate is never more than about a second stale.
export function createClock() {
  let off = 0
  return {
    sample(server: number, local: number) {
      off = server - local
    },
    offset: () => off
  }
}
