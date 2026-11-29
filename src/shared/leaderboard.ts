// The leaderboards (pure; playtest: "add leaderboards and achievements"): the fastest victories, with their crews, and
// the pilots with the most victories. Kept in the server's scene Storage; shown on the deck's RECORDS panel.
export const BOARD_SIZE = 10
export type Fastest = { s: number; crew: string[] }[] // seconds, the crew's names
export type Wins = Record<string, { name: string; n: number }> // by wallet

export function addFastest(b: Fastest, e: { s: number; crew: string[] }): Fastest {
  return [...b, { s: Math.round(e.s * 10) / 10, crew: e.crew }].sort((x, y) => x.s - y.s).slice(0, BOARD_SIZE)
}
export function addWins(w: Wins, crew: { a: string; name: string }[]): Wins {
  const out = { ...w }
  for (const c of crew) out[c.a] = { name: c.name, n: (out[c.a]?.n ?? 0) + 1 }
  return out
}
export const topWins = (w: Wins) => Object.values(w).sort((x, y) => y.n - x.n).slice(0, BOARD_SIZE)
