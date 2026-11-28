// The server's clock as seen from here (pure). Each sample is (server time, our time when it arrived); arriving late
// only ever makes the offset look smaller, so the largest offset seen in the last few seconds is the best estimate.
export function createClock(windowMs = 5000) {
  let samples: { off: number; at: number }[] = []
  return {
    sample(server: number, local: number) {
      samples.push({ off: server - local, at: local })
      samples = samples.filter((s) => local - s.at <= windowMs)
    },
    offset(): number {
      return samples.length ? Math.max(...samples.map((s) => s.off)) : 0
    }
  }
}
